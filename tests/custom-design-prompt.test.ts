import test from "node:test";
import assert from "node:assert/strict";
import { compileCustomDesignPrompt, customDesignGenerationSchema } from "../lib/custom-design-prompt";

test("existing generation requests retain garment-reference output", () => {
  const request = customDesignGenerationSchema.parse({ name: "Oxford draft", category: "Dress Shirt", description: "A blue Oxford with a white collar." });
  assert.equal(request.outputMode, "garment-reference");
  assert.match(compileCustomDesignPrompt(request), /centered front-facing garment/);
});

test("fabric-pattern output requests flat artwork suitable for every UV panel", () => {
  const request = customDesignGenerationSchema.parse({ name: "Botanical jersey", category: "Jersey", description: "Small botanical sprigs with coral diagonals.", colors: "navy, teal, coral and ivory", outputMode: "fabric-pattern" });
  const prompt = compileCustomDesignPrompt(request);
  assert.match(prompt, /flat, seamless, all-over textile print/);
  assert.match(prompt, /Do not depict a garment/);
  assert.match(prompt, /front, back, sleeve, collar and cuff UV regions/);
  assert.match(prompt, /navy, teal, coral and ivory/);
  assert.doesNotMatch(prompt, /Show a clean, centered front-facing garment/);
});
