-- =============================================================================
-- DwD AI Assistant chat history + feedback store
-- Target: workspace.databrickspractice
--
-- The proxy writes one row per completed assistant answer. User-level access is
-- enforced by the proxy using viewer_user_key + viewer_role from Power BI.
-- If this table is later exposed directly to BI users, add UC row filters on
-- viewer_user_key/current_user() before granting SELECT broadly.
-- =============================================================================

CREATE TABLE IF NOT EXISTS workspace.databrickspractice.dwd_ai_chat_history (
    history_id        STRING    COMMENT 'Client/proxy generated unique event ID.',
    event_ts          TIMESTAMP COMMENT 'UTC timestamp when the assistant answer or feedback was captured.',
    viewer_user_key   STRING    COMMENT 'Lowercase user key from Power BI, normally USERPRINCIPALNAME().',
    viewer_role       STRING    COMMENT 'Role from the report user-role table, e.g. viewer, author, admin.',
    assistant_profile STRING    COMMENT 'Proxy assistant profile used for this answer.',
    space_label       STRING    COMMENT 'Visual space label selected by the user.',
    conversation_id   STRING    COMMENT 'Databricks Genie conversation ID.',
    message_id        STRING    COMMENT 'Assistant message ID.',
    question          STRING    COMMENT 'User question text.',
    answer            STRING    COMMENT 'Assistant answer text.',
    generated_sql     STRING    COMMENT 'Generated SQL when exposed by Genie and permitted by the visual.',
    scope_text        STRING    COMMENT 'Report scope/filter summary sent with the request.',
    rating            STRING    COMMENT 'User rating: up, down, or blank.',
    feedback_comment  STRING    COMMENT 'Optional comment for positive feedback.',
    feedback_reason   STRING    COMMENT 'Optional reason/comment for negative feedback.',
    route_label       STRING    COMMENT 'Route label returned by the proxy/Genie.',
    trace_json        STRING    COMMENT 'Serialized trace details, redacted by the proxy.'
)
USING DELTA
COMMENT 'DwD AI Assistant chat history and user feedback. Scope access by viewer_user_key; authors/admins may retrieve all through the proxy.';
