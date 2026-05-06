/**
 * llmOrchestrator.js — analytics-grade pipeline for OpenAI / Bedrock.
 *
 * Wraps a chat-only LLM endpoint into a Genie-equivalent grounded answer:
 *   1. Build SQL prompt (schema + question + SELECT-only constraint)
 *   2. Call LLM, extract SQL from response
 *   3. Validate SELECT-only via sqlExecutor.isSelectOnly
 *   4. Execute SQL via sqlExecutor.executeSqlStatement
 *   5. Build narrative prompt (question + SQL + result rows)
 *   6. Call LLM again for the narrative
 *   7. Return Genie-shape response (status, content, sqlQuery, queryResult)
 *
 * IDEA-040 Cycle 7 — Phase 1 MVP. Happy path only — Phase 2 will add
 * retry-on-bad-SQL, large-result truncation handling, and Bedrock support.
 *
 * The visual code is unchanged: it reads `content + sqlQuery + queryResult`
 * from the proxy response, which matches the existing Genie shape.
 */

const { executeSqlStatement, isSelectOnly } = require('./sqlExecutor');

const SQL_SYSTEM_PROMPT = `You are a SQL writer for a Databricks SQL warehouse.
Given the schema below and a user question, output ONLY a single Databricks
SQL SELECT statement that answers the question. Rules:
- Only SELECT (no INSERT / UPDATE / DELETE / DROP / etc.).
- Use the exact table and column names from the schema.
- Wrap your SQL in a markdown code fence \`\`\`sql ... \`\`\`.
- No prose, no comments outside the fence, no preamble.
- If the schema cannot answer the question, return the literal string
  "-- INSUFFICIENT SCHEMA --" inside the fence.`;

const NARRATIVE_SYSTEM_PROMPT = `You are an analytics assistant.
Given a user question, the SQL that was run to answer it, and the result
rows, write a concise (<= 200 words) plain-English answer. Rules:
- Lead with the bottom-line answer.
- Cite specific numbers from the result.
- If the result is empty, say so politely and suggest a refinement.
- If the result was truncated, mention the cap.
- No SQL in the answer; the user already sees it separately.`;

/** Extract a SQL statement from LLM response text. Looks for a fenced
 *  code block (```sql ... ``` or ``` ... ```), falls back to the whole
 *  response if no fence is found and the response begins with SELECT. */
function extractSqlFromResponse(text) {
    if (!text) return null;
    const fenced = text.match(/```(?:sql)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
        const sql = fenced[1].trim();
        return sql || null;
    }
    const trimmed = text.trim();
    if (/^(select|with)\s/i.test(trimmed)) return trimmed;
    return null;
}

/** Build the second-call prompt. Caps result rows in the prompt context
 *  to ~100 rows so we don't blow the LLM's token budget on big result sets;
 *  the visual still receives the full row set for table rendering. */
function buildNarrativePrompt(question, sql, columns, rows, truncated, totalRowCount) {
    const sampleRows = rows.slice(0, 100);
    const tableMd = renderRowsAsMarkdown(columns, sampleRows);
    const truncNote = truncated
        ? `\n\nNOTE: Result was truncated to ${rows.length} rows (full size: ${totalRowCount}). Mention this in your answer.`
        : '';
    const sampleNote = rows.length > sampleRows.length
        ? `\n\nNOTE: Only the first ${sampleRows.length} of ${rows.length} returned rows are shown to you; reason about the visible sample.`
        : '';
    return `Question: ${question}

SQL executed:
\`\`\`sql
${sql}
\`\`\`

Result (${rows.length} row${rows.length === 1 ? '' : 's'}):
${tableMd}${truncNote}${sampleNote}`;
}

function renderRowsAsMarkdown(columns, rows) {
    if (!columns?.length) return '_no result columns_';
    if (!rows?.length) return '_no rows returned_';
    const header = `| ${columns.join(' | ')} |`;
    const sep = `| ${columns.map(() => '---').join(' | ')} |`;
    const body = rows.map(r => `| ${r.map(v => v === null || v === undefined ? '' : String(v)).join(' | ')} |`).join('\n');
    return [header, sep, body].join('\n');
}

/** The full happy-path orchestration. Returns the Genie-shape response
 *  the visual already knows how to render. */
async function orchestrateGroundedAnswer({
    profile,
    question,
    schemaContext,
    callLlm,           // (messages) => Promise<string> — provider-specific
    databricksRequest, // shared helper from server.js
    convId,
    msgId,
}) {
    if (!schemaContext || !schemaContext.trim()) {
        throw new Error('Schema context is required for grounded answers. Set profile.schemaContext in config.json.');
    }

    // Step 1+2: get SQL from LLM.
    const sqlMessages = [
        { role: 'system', content: SQL_SYSTEM_PROMPT },
        { role: 'user', content: `Schema:\n${schemaContext}\n\nQuestion: ${question}` },
    ];
    const sqlResponse = await callLlm(sqlMessages);
    const extractedSql = extractSqlFromResponse(sqlResponse);
    if (!extractedSql) {
        return {
            conversation_id: convId,
            message_id: msgId,
            status: 'COMPLETED',
            content: `I could not produce a SQL query for that question. Try rephrasing or scoping it more narrowly.\n\nLLM raw response:\n${sqlResponse?.slice(0, 500) || '(empty)'}`,
        };
    }
    if (extractedSql.includes('-- INSUFFICIENT SCHEMA --')) {
        return {
            conversation_id: convId,
            message_id: msgId,
            status: 'COMPLETED',
            content: `That question can't be answered from the configured schema. Add the missing tables/columns to profile.schemaContext or ask a different question.`,
        };
    }

    // Step 3: SELECT-only enforcement.
    if (!isSelectOnly(extractedSql)) {
        return {
            conversation_id: convId,
            message_id: msgId,
            status: 'FAILED',
            content: `The model produced a non-SELECT statement, which is not permitted. Refusing to execute.\n\n\`\`\`sql\n${extractedSql}\n\`\`\``,
            sqlQuery: extractedSql,
        };
    }

    // Step 4: execute.
    let execResult;
    try {
        execResult = await executeSqlStatement({ profile, sql: extractedSql, databricksRequest });
    } catch (err) {
        return {
            conversation_id: convId,
            message_id: msgId,
            status: 'FAILED',
            content: `SQL execution failed: ${err.message}`,
            sqlQuery: extractedSql,
            error: err.message,
        };
    }

    // Step 5+6: get narrative from LLM.
    const narrativePrompt = buildNarrativePrompt(
        question,
        extractedSql,
        execResult.columns,
        execResult.rows,
        execResult.truncated,
        execResult.totalRowCount
    );
    const narrativeMessages = [
        { role: 'system', content: NARRATIVE_SYSTEM_PROMPT },
        { role: 'user', content: narrativePrompt },
    ];
    let narrative;
    try {
        narrative = await callLlm(narrativeMessages);
    } catch (err) {
        // SQL succeeded but narrative failed — return the data with a fallback message.
        narrative = `SQL ran successfully but the narrative pass failed: ${err.message}. The data is shown below.`;
    }

    // Step 7: Genie-shape response.
    return {
        conversation_id: convId,
        message_id: msgId,
        status: 'COMPLETED',
        content: narrative,
        sqlQuery: extractedSql,
        queryResult: {
            columns: execResult.columns,
            rows: execResult.rows,
        },
        statement_id: execResult.statementId,
        execution_time_ms: execResult.executionTimeMs,
        truncated: execResult.truncated,
        rows_returned: execResult.rowsReturned,
    };
}

// ── Retry-on-bad-SQL wrapper (IDEA-040 Phase 2) ───────────────────────────────
// When the LLM emits SQL that fails to execute against Databricks with a
// SYNTACTIC error (column-not-found, table-not-found, syntax-error), we
// retry ONCE with the error message appended to the user prompt so the
// model can self-correct. Permission/auth failures are NOT retried — the
// model can't fix them, and looping wastes tokens.
//
// Single retry only. If the second attempt also fails we propagate the
// failure unchanged. No infinite loops.

const SYNTACTIC_ERROR_PATTERNS = [
    /UNRESOLVED_COLUMN/i,
    /COLUMN_NOT_FOUND/i,
    /column\s+(?:['"`]?[\w.]+['"`]?\s+)?(?:cannot be resolved|is not found|does not exist|not found)/i,
    /TABLE_OR_VIEW_NOT_FOUND/i,
    /table\s+(?:['"`]?[\w.]+['"`]?\s+)?(?:cannot be resolved|is not found|does not exist|not found)/i,
    /no such (?:table|view|column)/i,
    /PARSE_SYNTAX_ERROR/i,
    /SYNTAX_ERROR/i,
    /syntax error/i,
    /UNRESOLVED_REFERENCE/i,
    /AMBIGUOUS_REFERENCE/i,
    /MISSING_COLUMN/i,
    /AnalysisException/i,
    /ParseException/i,
];

const NON_RETRYABLE_PATTERNS = [
    /UNAUTHORIZED/i,
    /FORBIDDEN/i,
    /PERMISSION_DENIED/i,
    /access (?:denied|forbidden)/i,
    /authentication failed/i,
    /\b401\b/,
    /\b403\b/,
    /Insufficient privileges/i,
    /not authorized/i,
];

function isSyntacticSqlError(message) {
    if (!message || typeof message !== 'string') return false;
    // Auth failures ALWAYS dominate — never retry them even if the upstream
    // response contains a syntax-flavoured word as well.
    if (NON_RETRYABLE_PATTERNS.some(re => re.test(message))) return false;
    return SYNTACTIC_ERROR_PATTERNS.some(re => re.test(message));
}

/**
 * Wrap a grounded-answer handler so that a single retry is performed when
 * the SQL fails with a syntactic error. The retry prepends the error to
 * the user question so the LLM can self-correct.
 *
 * @param {function} handler  An (args) => Promise<resultShape> that runs
 *   the full LLM → SQL → execute → narrative pipeline (e.g. orchestrateGroundedAnswer).
 * @param {object} args  Same args object passed to the handler. The wrapper
 *   only mutates a copy of args.question for the retry attempt.
 * @returns {Promise<{result, attempts, retried}>}
 */
async function withRetryOnBadSql(handler, args) {
    const first = await handler(args);
    // Result must have status 'FAILED' with an error string for retry to apply.
    const failed = first && first.status === 'FAILED' && typeof first.error === 'string';
    if (!failed) {
        return { result: first, attempts: 1, retried: false };
    }
    if (!isSyntacticSqlError(first.error)) {
        return { result: first, attempts: 1, retried: false };
    }

    const previousSql = first.sqlQuery || '(unknown)';
    const trimmedErr = String(first.error).slice(0, 500);
    // Wave 22 — append the prior failure as opaque text. We do NOT inject
    // raw error JSON; the orchestrator's prompt template controls quoting.
    const augmentedQuestion =
        `${args.question}\n\nNOTE: A previous attempt failed.\n` +
        `Previous SQL:\n${previousSql}\n\n` +
        `Error message: ${trimmedErr}\n` +
        `Please correct the SQL and try again — do not repeat the same error.`;

    const second = await handler({ ...args, question: augmentedQuestion });
    return { result: second, attempts: 2, retried: true };
}

module.exports = {
    orchestrateGroundedAnswer,
    extractSqlFromResponse,
    buildNarrativePrompt,
    renderRowsAsMarkdown,
    SQL_SYSTEM_PROMPT,
    NARRATIVE_SYSTEM_PROMPT,
    // Phase 2 additions
    withRetryOnBadSql,
    isSyntacticSqlError,
    __retry_internals: { SYNTACTIC_ERROR_PATTERNS, NON_RETRYABLE_PATTERNS },
};
