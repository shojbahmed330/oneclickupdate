import { test } from "node:test";
import assert from "node:assert/strict";

import { parseAdbDevices, parseUiNodes } from "./runtime-qa.mjs";

test("parses connected adb devices", () => {
  const devices = parseAdbDevices(
    "List of devices attached\n1478238576010453\tdevice\nemulator-5554\toffline\n",
  );
  assert.deepEqual(devices, [{ serial: "1478238576010453", state: "device" }]);
});

test("parses visible text, descriptions and tap coordinates", () => {
  const nodes = parseUiNodes(`
    <hierarchy>
      <node text="Get started" content-desc="" bounds="[10,20][110,60]" />
      <node text="" content-desc="Already have an account? Sign in" bounds="[0,100][390,160]" />
    </hierarchy>
  `);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].text, "Get started");
  assert.equal(nodes[0].x, 60);
  assert.equal(nodes[0].y, 40);
  assert.equal(nodes[1].description, "Already have an account? Sign in");
});

test("decodes XML entities", () => {
  const nodes = parseUiNodes(
    `<node text="A &amp; B &quot;quoted&quot;" bounds="[0,0][10,10]" />`,
  );
  assert.equal(nodes[0].text, 'A & B "quoted"');
});
