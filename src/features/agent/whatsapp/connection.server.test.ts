import { describe, expect, test } from "vitest";
import { choosePhoneNumber, toConnectionStatus } from "./connection.server";
import type { PhoneNumberInfo } from "./graph-client.server";

const phone = (id: string, over: Partial<PhoneNumberInfo> = {}): PhoneNumberInfo => ({
  id,
  displayPhoneNumber: null,
  verifiedName: null,
  qualityRating: null,
  isOnBizApp: false,
  platformType: null,
  ...over,
});

describe("choosePhoneNumber", () => {
  const coexisting = phone("B", { isOnBizApp: true, platformType: "CLOUD_API" });

  test("o número pedido pelo navegador só vale se existe no WABA", () => {
    expect(choosePhoneNumber([phone("A"), coexisting], "A")?.id).toBe("A");
    expect(choosePhoneNumber([phone("A"), coexisting], "FORGED")?.id).toBe("B");
  });
  test("prefere o número em coexistência", () => {
    expect(choosePhoneNumber([phone("A"), coexisting], undefined)?.id).toBe("B");
  });
  test("um único número sem coexistência é aceito; vários sem critério, não", () => {
    expect(choosePhoneNumber([phone("A")], undefined)?.id).toBe("A");
    expect(choosePhoneNumber([phone("A"), phone("C")], undefined)).toBeNull();
    expect(choosePhoneNumber([], undefined)).toBeNull();
  });
});

describe("toConnectionStatus", () => {
  const row = {
    status: "connected",
    display_phone_number: "+55 11 99999-0000",
    verified_name: "The Self",
    quality_rating: "GREEN",
    onboarded_at: "2026-12-02T00:00:00Z",
    agent_enabled: false,
    agent_allowlist: ["5511999990000"],
  };
  test("needs_reconnect vira error; os demais mantêm o nome", () => {
    expect(toConnectionStatus({ ...row, status: "needs_reconnect" }).status).toBe("error");
    expect(toConnectionStatus({ ...row, status: "disconnected" }).status).toBe("disconnected");
    expect(toConnectionStatus(row)).toMatchObject({
      status: "connected",
      connectedAt: "2026-12-02T00:00:00Z",
      allowlist: ["5511999990000"],
    });
  });
});
