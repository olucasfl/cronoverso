import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cachedFetch, esquecer, PREFIXO } from "./requestManager.ts";

const disco = new Map<string, string>();
let cheio = false;
globalThis.localStorage = new Proxy({} as Storage, {
  get: (_, p) =>
    p === "getItem" ? (k: string) => disco.get(k) ?? null
    : p === "removeItem" ? (k: string) => disco.delete(k)
    : p === "setItem" ? (k: string, v: string) => {
        if (cheio && [...disco.keys()].some((x) => x.includes("velho"))) throw new Error("QuotaExceededError");
        disco.set(k, v);
      }
    : undefined,
  ownKeys: () => [...disco.keys()],
  getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
});

beforeEach(() => { esquecer(); disco.clear(); cheio = false; });

test("duas chamadas juntas fazem uma requisição; a terceira sai do cache", async () => {
  let vezes = 0;
  const buscar = async () => ++vezes;
  const [a, b] = await Promise.all([cachedFetch("k", buscar, 1000), cachedFetch("k", buscar, 1000)]);
  assert.deepEqual([a.dados, b.dados, vezes], [1, 1, 1]);
  assert.equal((await cachedFetch("k", buscar, 1000)).origem, "cache");
});

test("sem rede, devolve a cópia vencida; sem cópia, falha", async () => {
  await cachedFetch("k", async () => "salvo", -1);
  const falhar = async () => { throw new Error("sem rede"); };
  assert.deepEqual(await cachedFetch("k", falhar, 1000), { dados: "salvo", origem: "offline" });
  await assert.rejects(cachedFetch("outro", falhar, 1000), /sem rede/);
});

test("só aborta a requisição quando todos desistem", async () => {
  let abortou = false;
  const buscar = (s: AbortSignal) => new Promise((_, no) => s.addEventListener("abort", () => { abortou = true; no(new Error("x")); }));
  const um = new AbortController(), dois = new AbortController();
  const p1 = cachedFetch("k", buscar, 1000, { signal: um.signal });
  const p2 = cachedFetch("k", buscar, 1000, { signal: dois.signal });
  um.abort();
  await assert.rejects(p1);
  assert.equal(abortou, false);
  dois.abort();
  await assert.rejects(p2);
  assert.equal(abortou, true);
});

test("com o armazenamento cheio, apaga os vencidos e grava", async () => {
  disco.set(PREFIXO + "velho", JSON.stringify({ dados: 1, expira: 0 }));
  cheio = true;
  await cachedFetch("novo", async () => 2, 1000);
  assert.deepEqual([...disco.keys()], [PREFIXO + "novo"]);
});
