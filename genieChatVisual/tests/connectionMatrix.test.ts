import { describe, it, expect } from "vitest";
import {
    decode,
    encode,
    isSupported,
    requiredFields,
    TRANSPORTS,
    BACKENDS,
    Transport,
    Backend
} from "../src/connectionMatrix";
import { ConnectionMode } from "../src/settings";

const ALL_MODES: ConnectionMode[] = ["auto", "proxy", "direct", "gateway", "supervisor", "azure-openai", "bedrock"];

describe("decode — every connectionMode maps to a defined (transport, backend) pair", () => {
    for (const mode of ALL_MODES) {
        it(`decode("${mode}") yields a defined Transport + Backend`, () => {
            const v = decode(mode);
            expect(TRANSPORTS).toContain(v.transport);
            expect(BACKENDS).toContain(v.backend);
        });
    }

    it("decode collapses every Genie-single transport into the right Transport", () => {
        expect(decode("auto")).toEqual({ transport: "auto", backend: "genie-single" });
        expect(decode("proxy")).toEqual({ transport: "proxy", backend: "genie-single" });
        expect(decode("direct")).toEqual({ transport: "direct", backend: "genie-single" });
        expect(decode("gateway")).toEqual({ transport: "gateway", backend: "genie-single" });
    });

    it("decode collapses non-Genie backends to Proxy transport", () => {
        expect(decode("supervisor")).toEqual({ transport: "proxy", backend: "genie-supervisor" });
        expect(decode("azure-openai")).toEqual({ transport: "proxy", backend: "azure-openai" });
        expect(decode("bedrock")).toEqual({ transport: "proxy", backend: "bedrock" });
    });
});

describe("encode — collapses (transport, backend) back to ConnectionMode", () => {
    it("non-Genie backends always encode to their dedicated mode regardless of transport", () => {
        for (const t of TRANSPORTS) {
            expect(encode(t, "genie-supervisor")).toBe("supervisor");
            expect(encode(t, "azure-openai")).toBe("azure-openai");
            expect(encode(t, "bedrock")).toBe("bedrock");
        }
    });

    it("Genie single space encodes by transport", () => {
        expect(encode("auto", "genie-single")).toBe("auto");
        expect(encode("proxy", "genie-single")).toBe("proxy");
        expect(encode("direct", "genie-single")).toBe("direct");
        expect(encode("gateway", "genie-single")).toBe("gateway");
    });
});

describe("encode/decode round-trip — every supported pair survives the conversion", () => {
    for (const t of TRANSPORTS) {
        for (const b of BACKENDS) {
            if (!isSupported(t, b).ok) continue;
            it(`(${t}, ${b}) → ConnectionMode → (${t}, ${b})`, () => {
                const mode = encode(t, b);
                expect(decode(mode)).toEqual({ transport: t, backend: b });
            });
        }
    }
});

describe("isSupported — validity matrix", () => {
    it("Genie single space works on every transport", () => {
        for (const t of TRANSPORTS) {
            expect(isSupported(t, "genie-single").ok).toBe(true);
        }
    });

    it("Proxy supports every backend", () => {
        for (const b of BACKENDS) {
            expect(isSupported("proxy", b).ok).toBe(true);
        }
    });

    const blockedCells: Array<[Transport, Backend]> = [
        ["auto", "genie-supervisor"],
        ["auto", "azure-openai"],
        ["auto", "bedrock"],
        ["direct", "genie-supervisor"],
        ["direct", "azure-openai"],
        ["direct", "bedrock"],
        ["gateway", "genie-supervisor"],
        ["gateway", "azure-openai"],
        ["gateway", "bedrock"]
    ];
    for (const [t, b] of blockedCells) {
        it(`(${t}, ${b}) is blocked with a reason`, () => {
            const res = isSupported(t, b);
            expect(res.ok).toBe(false);
            expect(res.reason).toBeTruthy();
            expect(res.reason!.length).toBeGreaterThan(10);
        });
    }
});

describe("requiredFields — drives Step 3 form", () => {
    it("(proxy, genie-single) requires apiBaseUrl, optional assistantProfile + proxyKey", () => {
        const fields = requiredFields("proxy", "genie-single");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.apiBaseUrl).toBe(true);
        expect(map.proxyKey).toBe(false);
        expect(map.assistantProfile).toBe(false);
        expect(map.host).toBeUndefined();
        expect(map.token).toBeUndefined();
    });

    it("(proxy, genie-supervisor) requires apiBaseUrl + assistantProfile (the supervisor profile)", () => {
        const fields = requiredFields("proxy", "genie-supervisor");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.apiBaseUrl).toBe(true);
        expect(map.assistantProfile).toBe(true);
    });

    it("(proxy, azure-openai) requires apiBaseUrl + assistantProfile (azure profile)", () => {
        const fields = requiredFields("proxy", "azure-openai");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.apiBaseUrl).toBe(true);
        expect(map.assistantProfile).toBe(true);
    });

    it("(proxy, bedrock) requires apiBaseUrl + assistantProfile (bedrock profile)", () => {
        const fields = requiredFields("proxy", "bedrock");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.apiBaseUrl).toBe(true);
        expect(map.assistantProfile).toBe(true);
    });

    it("(direct, genie-single) requires host + token + spaceId; warehouseId optional", () => {
        const fields = requiredFields("direct", "genie-single");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.host).toBe(true);
        expect(map.token).toBe(true);
        expect(map.spaceId).toBe(true);
        expect(map.warehouseId).toBe(false);
        expect(map.apiBaseUrl).toBeUndefined();
    });

    it("(gateway, genie-single) requires host + token + spaceId, no proxy fields", () => {
        const fields = requiredFields("gateway", "genie-single");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.host).toBe(true);
        expect(map.token).toBe(true);
        expect(map.spaceId).toBe(true);
        expect(map.apiBaseUrl).toBeUndefined();
        expect(map.proxyKey).toBeUndefined();
    });

    it("(auto, genie-single) reveals apiBaseUrl + host (both optional — fallback chain)", () => {
        const fields = requiredFields("auto", "genie-single");
        const map = Object.fromEntries(fields.map(f => [f.name, f.required]));
        expect(map.apiBaseUrl).toBe(false);
        expect(map.host).toBe(false);
    });

    it("returns each field at most once (no duplicates after dedup)", () => {
        for (const t of TRANSPORTS) {
            for (const b of BACKENDS) {
                if (!isSupported(t, b).ok) continue;
                const fields = requiredFields(t, b);
                const names = fields.map(f => f.name);
                expect(new Set(names).size).toBe(names.length);
            }
        }
    });
});
