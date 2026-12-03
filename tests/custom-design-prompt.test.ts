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
  assert.match(prompt, /Seamless repeating surface pattern/);
  assert.match(prompt, /full-bleed square digital canvas/);
  assert.match(prompt, /Match opposite edges/);
  assert.match(prompt, /navy, teal, coral and ivory/);
  assert.doesNotMatch(prompt, /Show a clean, centered front-facing garment/);
  assert.doesNotMatch(prompt, /Botanical jersey|Jersey|Intended garment|UV regions/);
});

test('print prompts exclude product metadata even when the selected clothing is pants',()=>{
  for(const outputMode of ['fabric-pattern','panel-artwork']){
    const request=customDesignGenerationSchema.parse({name:'Running pants',category:'Pants',description:'Floral pattern with red and yellow accents',outputMode,panel:'front'});
    const prompt=compileCustomDesignPrompt(request);
    assert.match(prompt,/Floral pattern with red and yellow accents/);
    assert.doesNotMatch(prompt,/pants|Running pants|front panel|orthographic artwork for/i);
    assert.match(prompt,/not a product decorated with it/);
  }
});
