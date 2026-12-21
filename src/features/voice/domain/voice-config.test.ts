import { describe, expect, test } from "vitest";
import {
  ipRateKey,
  isCallsPaused,
  isNgrokUrl,
  isPhoneDataEnabled,
  parseAllowedOrigins,
  resolveClientIp,
  resolveCorsOrigin,
  resolvePhoneHashKey,
  ENGINE_BOOT_RETRY_DELAYS_MS,
  resolvePort,
} from "./voice-config";

describe("resolvePort", () => {
  test("PORT vence VOICE_PORT", () => {
    expect(resolvePort({ PORT: "10000", VOICE_PORT: "3101" })).toBe(10000);
  });
  test("cai em VOICE_PORT e depois em 3001", () => {
    expect(resolvePort({ VOICE_PORT: "3101" })).toBe(3101);
    expect(resolvePort({})).toBe(3001);
  });
  test("ignora valor vazio, não numérico ou fora da faixa", () => {
    expect(resolvePort({ PORT: "", VOICE_PORT: "abc" })).toBe(3001);
    expect(resolvePort({ PORT: "0" })).toBe(3001);
    expect(resolvePort({ PORT: "70000", VOICE_PORT: "3101" })).toBe(3101);
    expect(resolvePort({ PORT: "30.5" })).toBe(3001);
  });
});

describe("parseAllowedOrigins", () => {
  test("separa por vírgula, apara espaços e barra final", () => {
    expect(parseAllowedOrigins(" https://a.onrender.com/ , https://b.com ,,")).toEqual([
      "https://a.onrender.com",
      "https://b.com",
    ]);
  });
  test("ausente ou vazio vira lista vazia", () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins("  ")).toEqual([]);
  });
});

describe("resolveCorsOrigin", () => {
  test("sem lista, em desenvolvimento, libera qualquer origem como antes", () => {
    expect(resolveCorsOrigin("https://x.com", [], false)).toBe("*");
    expect(resolveCorsOrigin(undefined, [], false)).toBe("*");
  });
  test("sem lista, em produção, nega em vez de abrir para todos", () => {
    expect(resolveCorsOrigin("https://x.com", [], true)).toBeNull();
    expect(resolveCorsOrigin(undefined, [], true)).toBeNull();
  });
  test("com lista, devolve só a origem permitida (produção ou não)", () => {
    const allowed = ["https://guia-web.onrender.com"];
    for (const isProduction of [true, false]) {
      expect(resolveCorsOrigin("https://guia-web.onrender.com", allowed, isProduction)).toBe(
        "https://guia-web.onrender.com",
      );
      expect(resolveCorsOrigin("https://evil.com", allowed, isProduction)).toBeNull();
      expect(resolveCorsOrigin(undefined, allowed, isProduction)).toBeNull();
    }
  });
});

describe("isPhoneDataEnabled", () => {
  test("só o valor exato true liga", () => {
    expect(isPhoneDataEnabled({ VOICE_PHONE_DATA_ENABLED: "true" })).toBe(true);
  });
  test("ausente, vazio ou qualquer outro valor fica desligado", () => {
    for (const value of [undefined, "", "false", "TRUE", "True", "1", "yes", " true", "true "]) {
      expect(isPhoneDataEnabled({ VOICE_PHONE_DATA_ENABLED: value })).toBe(false);
    }
    expect(isPhoneDataEnabled({})).toBe(false);
  });
});

describe("isNgrokUrl", () => {
  test("reconhece domínios do ngrok", () => {
    expect(isNgrokUrl("wss://abc.ngrok-free.app/ws")).toBe(true);
    expect(isNgrokUrl("wss://abc.ngrok.dev/ws")).toBe(true);
  });
  test("não reconhece o Render nem texto inválido", () => {
    expect(isNgrokUrl("wss://guia-voz.onrender.com/ws")).toBe(false);
    expect(isNgrokUrl("não é url")).toBe(false);
  });
});

describe("ipRateKey", () => {
  test("IPv4 fica como está", () => {
    expect(ipRateKey("203.0.113.9")).toBe("203.0.113.9");
  });
  test("IPv6 do mesmo /64 vira a mesma chave", () => {
    const a = ipRateKey("2001:db8:abcd:12:1111:2222:3333:4444");
    const b = ipRateKey("2001:DB8:abcd:0012:ffff::1");
    expect(a).toBe("2001:db8:abcd:12::/64");
    expect(b).toBe(a);
  });
  test("IPv6 de /64 diferentes viram chaves diferentes", () => {
    expect(ipRateKey("2001:db8:abcd:13::1")).not.toBe(ipRateKey("2001:db8:abcd:12::1"));
  });
  test("expande :: no meio, no começo e no fim", () => {
    expect(ipRateKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipRateKey("::1")).toBe("0:0:0:0::/64");
    expect(ipRateKey("fe80::")).toBe("fe80:0:0:0::/64");
  });
  test("IPv4 mapeado em IPv6 vira o IPv4", () => {
    expect(ipRateKey("::ffff:198.51.100.7")).toBe("198.51.100.7");
  });
  test("ignora o escopo de interface (zone id)", () => {
    expect(ipRateKey("fe80::1%en0")).toBe("fe80:0:0:0::/64");
  });
});

describe("resolveClientIp", () => {
  test("sem cabeçalho confiável, usa só o socket e ignora x-forwarded-for e cf-connecting-ip", () => {
    expect(
      resolveClientIp(
        { "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "6.6.6.6" },
        "10.0.0.2",
      ),
    ).toBe("10.0.0.2");
  });
  test("com cabeçalho confiável, usa o valor dele", () => {
    expect(
      resolveClientIp(
        { "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "6.6.6.6" },
        "10.0.0.2",
        "cf-connecting-ip",
      ),
    ).toBe("203.0.113.9");
  });
  test("nome do cabeçalho não diferencia maiúsculas", () => {
    expect(
      resolveClientIp({ "cf-connecting-ip": "203.0.113.9" }, "10.0.0.2", " CF-Connecting-IP "),
    ).toBe("203.0.113.9");
  });
  test("cabeçalho configurado como x-forwarded-for usa a primeira entrada", () => {
    expect(
      resolveClientIp(
        { "x-forwarded-for": "198.51.100.7, 10.0.0.1" },
        "10.0.0.2",
        "x-forwarded-for",
      ),
    ).toBe("198.51.100.7");
  });
  test("cabeçalho confiável ausente ou inválido cai no socket", () => {
    expect(resolveClientIp({}, "10.0.0.2", "cf-connecting-ip")).toBe("10.0.0.2");
    expect(resolveClientIp({ "cf-connecting-ip": "lixo" }, "10.0.0.2", "cf-connecting-ip")).toBe(
      "10.0.0.2",
    );
  });
  test("agrupa IPv6 por /64 também a partir do socket", () => {
    expect(resolveClientIp({}, "2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64");
  });
  test("aceita cabeçalho repetido (array)", () => {
    expect(
      resolveClientIp(
        { "cf-connecting-ip": ["198.51.100.7", "1.1.1.1"] },
        undefined,
        "cf-connecting-ip",
      ),
    ).toBe("198.51.100.7");
  });
  test("sem nenhum IP válido, usa um valor fixo", () => {
    expect(resolveClientIp({}, undefined)).toBe("unknown");
  });
});

describe("isCallsPaused", () => {
  test("só o valor exato true pausa", () => {
    expect(isCallsPaused({ VOICE_CALLS_PAUSED: "true" })).toBe(true);
    for (const value of ["false", "TRUE", "1", "", " true", undefined]) {
      expect(isCallsPaused({ VOICE_CALLS_PAUSED: value })).toBe(false);
    }
    expect(isCallsPaused({})).toBe(false);
  });
});

describe("resolvePhoneHashKey", () => {
  test("aceita chave de 32 caracteres ou mais (com trim)", () => {
    const key = "a".repeat(64);
    expect(resolvePhoneHashKey({ VOICE_PHONE_HASH_KEY: ` ${key} ` })).toBe(key);
    expect(resolvePhoneHashKey({ VOICE_PHONE_HASH_KEY: "b".repeat(32) })).toBe("b".repeat(32));
  });

  test("ausente, vazia ou curta vale como sem chave", () => {
    expect(resolvePhoneHashKey({})).toBeNull();
    expect(resolvePhoneHashKey({ VOICE_PHONE_HASH_KEY: "" })).toBeNull();
    expect(resolvePhoneHashKey({ VOICE_PHONE_HASH_KEY: "c".repeat(31) })).toBeNull();
  });
});

describe("subida do Speech Engine (D-08)", () => {
  test("5 tentativas em até ~60 s", () => {
    expect(ENGINE_BOOT_RETRY_DELAYS_MS).toHaveLength(4);
    const total = ENGINE_BOOT_RETRY_DELAYS_MS.reduce((sum, ms) => sum + ms, 0);
    expect(total).toBeGreaterThan(40_000);
    expect(total).toBeLessThanOrEqual(60_000);
  });
});
