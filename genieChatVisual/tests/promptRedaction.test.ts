import { describe, it, expect } from 'vitest';
import { redactAuthorPrompt, detectAuthorPromptSecrets } from '../src/promptRedaction';

describe('redactAuthorPrompt', () => {
    it('returns empty string for null/undefined/empty input', () => {
        expect(redactAuthorPrompt(null)).toBe('');
        expect(redactAuthorPrompt(undefined)).toBe('');
        expect(redactAuthorPrompt('')).toBe('');
    });

    it('passes clean text through unchanged', () => {
        const input = 'Sales is the most important metric. Always report YoY change.';
        expect(redactAuthorPrompt(input)).toBe(input);
    });

    it('redacts a Databricks PAT', () => {
        const out = redactAuthorPrompt('use this PAT: dapi1234567890abcdef1234567890abcdef for the test env');
        expect(out).toContain('[redacted]');
        expect(out).not.toContain('dapi1234567890abcdef1234567890abcdef');
    });

    it('redacts a GitHub token', () => {
        const out = redactAuthorPrompt('token: ghp_abcdefghijklmnopqrstuvwxyz0123456789');
        expect(out).toContain('[redacted]');
        expect(out).not.toContain('ghp_');
    });

    it('redacts an AWS access key', () => {
        const out = redactAuthorPrompt('AWS key AKIAIOSFODNN7EXAMPLE here');
        expect(out).toContain('[redacted]');
        expect(out).not.toContain('AKIAIOSFODNN7EXAMPLE');
    });

    it('redacts an OpenAI-style key', () => {
        const out = redactAuthorPrompt('OPENAI_API_KEY=sk-1234567890abcdefghijklmnopqrstuv');
        expect(out).toContain('[redacted]');
        expect(out).not.toMatch(/sk-1234567890abcdef/);
    });

    it('redacts an inline Bearer token', () => {
        const out = redactAuthorPrompt('curl -H "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig"');
        expect(out).toContain('[redacted]');
    });

    it('redacts a JWT', () => {
        const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
        const out = redactAuthorPrompt(`token = ${jwt}`);
        expect(out).toContain('[redacted]');
        expect(out).not.toContain(jwt);
    });

    it('redacts an email address', () => {
        const out = redactAuthorPrompt('Contact rajesh.kumar@example.com for access.');
        expect(out).toContain('[redacted]');
        expect(out).not.toContain('rajesh.kumar@example.com');
    });

    it('redacts multiple different secrets in one string', () => {
        const out = redactAuthorPrompt(
            'PAT dapi1234567890abcdef1234567890abcdef and email user@x.com and key AKIAIOSFODNN7EXAMPLE'
        );
        // Three placeholders, no leakage.
        expect((out.match(/\[redacted\]/g) || []).length).toBeGreaterThanOrEqual(3);
        expect(out).not.toContain('dapi1234567890abcdef1234567890abcdef');
        expect(out).not.toContain('user@x.com');
        expect(out).not.toContain('AKIAIOSFODNN7EXAMPLE');
    });
});

describe('detectAuthorPromptSecrets', () => {
    it('returns an empty list for clean text', () => {
        expect(detectAuthorPromptSecrets('Just normal text.')).toEqual([]);
    });

    it('detects a PAT', () => {
        const hits = detectAuthorPromptSecrets('dapi1234567890abcdef1234567890abcdef');
        expect(hits).toContain('databricks-pat');
    });

    it('detects multiple distinct secret types', () => {
        const hits = detectAuthorPromptSecrets(
            'token=ghp_abcdefghijklmnopqrstuvwxyz0123456789 mailto:x@y.com'
        );
        expect(hits).toContain('github-token');
        expect(hits).toContain('email');
    });

    it('does not mutate global regex state across calls', () => {
        const text = 'AKIAIOSFODNN7EXAMPLE';
        const first = detectAuthorPromptSecrets(text);
        const second = detectAuthorPromptSecrets(text);
        expect(first).toEqual(second);
    });
});
