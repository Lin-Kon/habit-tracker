import {test} from "node:test";
import assert from "node:assert/strict";
import {ev,reset} from "./helpers.js";

test("each habit colour maps to a stable pattern from 0 to 3",()=>{
  reset();
  assert.equal(ev(`patOf({color:PAL[4]})`),0);
  assert.equal(ev(`patOf({color:PAL[5]})`),1);
  assert.equal(ev(`patOf({color:PAL[6]})`),2);
  assert.equal(ev(`patOf({color:PAL[7]})`),3);
});