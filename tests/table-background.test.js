// Masa arka planı testleri (js/ui/table-background.js)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { TABLE_BACKGROUNDS, getTableBackground } from "../js/ui/table-background.js";

test("Listedeki tüm fotoğraflar ana klasörde var", () => {
  for (const file of TABLE_BACKGROUNDS) {
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `eksik dosya: ${file}`);
  }
});

test("Fotoğraf her elde değişir ve liste bitince başa döner", () => {
  for (let hand = 1; hand < 20; hand++) {
    assert.notEqual(getTableBackground(hand), getTableBackground(hand + 1));
  }
  assert.equal(getTableBackground(1), TABLE_BACKGROUNDS[0]);
  assert.equal(getTableBackground(TABLE_BACKGROUNDS.length + 1), TABLE_BACKGROUNDS[0]);
  assert.equal(getTableBackground(undefined), TABLE_BACKGROUNDS[0]);
});
