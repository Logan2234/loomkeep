import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import "reflect-metadata";
import { SetSubscriptionPriceBody } from "./subscription-price.dto";

async function errorsFor(amountMinor: number, currency = "EUR") {
  return validate(
    plainToInstance(SetSubscriptionPriceBody, { amountMinor, currency }),
  );
}

describe("SetSubscriptionPriceBody", () => {
  it.each([
    [1349, "EUR"],
    [18_600_000, "IDR"],
    [449_000, "HUF"],
  ])("accepts %s %s, a real monthly plan", async (amountMinor, currency) => {
    expect(await errorsFor(amountMinor, currency)).toHaveLength(0);
  });

  it.each([-1, 13.49, 100_000_001])("refuses %s", async (amountMinor) => {
    expect(await errorsFor(amountMinor)).not.toHaveLength(0);
  });

  it("refuses a currency that isn't an ISO code", async () => {
    expect(await errorsFor(1349, "eur")).not.toHaveLength(0);
  });
});
