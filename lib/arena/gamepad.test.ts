import test from "node:test";
import assert from "node:assert/strict";
import { deadzone } from "./gamepad.ts";

test("zona morta do analógico: ignora ruído e reescala o resto", () => {
  assert.equal(deadzone(0.1), 0);
  assert.equal(deadzone(-0.15), 0);
  assert.equal(deadzone(1), 1);
  assert.equal(deadzone(-1), -1);
  assert.ok(deadzone(0.5) > 0 && deadzone(0.5) < 0.5);
});
