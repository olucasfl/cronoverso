/** Cache do navegador em camadas: memória, localStorage e uma só requisição por chave em andamento. */
export type Origem = "rede" | "cache" | "offline";
export type Resultado<T> = { dados: T; origem: Origem };

type Guardado = { dados: unknown; expira: number };
type EmVoo = { promessa: Promise<Resultado<unknown>>; controle: AbortController; interessados: number };

export const PREFIXO = "cv-cache:";
export const HORA = 3_600_000;
export const DIA = 24 * HORA;

const memoria = new Map<string, Guardado>();
const emVoo = new Map<string, EmVoo>();

function ler(chave: string): Guardado | null {
  const naMemoria = memoria.get(chave);
  if (naMemoria) return naMemoria;
  try {
    const texto = localStorage.getItem(PREFIXO + chave);
    return texto ? (JSON.parse(texto) as Guardado) : null;
  } catch {
    return null;
  }
}

function limparVencidos() {
  for (const chave of Object.keys(localStorage)) {
    if (!chave.startsWith(PREFIXO)) continue;
    try {
      if ((JSON.parse(localStorage.getItem(chave)!) as Guardado).expira < Date.now()) localStorage.removeItem(chave);
    } catch {
      localStorage.removeItem(chave);
    }
  }
}

function gravar(chave: string, item: Guardado) {
  memoria.set(chave, item);
  const texto = JSON.stringify(item);
  try {
    localStorage.setItem(PREFIXO + chave, texto);
  } catch {
    // Cheio: apaga os vencidos e tenta uma vez. Se não couber, fica só na memória.
    try {
      limparVencidos();
      localStorage.setItem(PREFIXO + chave, texto);
    } catch {}
  }
}

export function cachedFetch<T>(
  chave: string,
  buscar: (signal: AbortSignal) => Promise<T>,
  ttlMs: number,
  { signal }: { signal?: AbortSignal } = {},
): Promise<Resultado<T>> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const salvo = ler(chave);
  if (salvo && salvo.expira > Date.now()) {
    memoria.set(chave, salvo);
    return Promise.resolve({ dados: salvo.dados as T, origem: "cache" });
  }

  let voo = emVoo.get(chave);
  if (!voo) {
    const controle = new AbortController();
    const promessa: Promise<Resultado<unknown>> = buscar(controle.signal)
      .then((dados) => {
        gravar(chave, { dados, expira: Date.now() + ttlMs });
        return { dados, origem: "rede" as const };
      })
      .catch((erro) => {
        // Sem rede, um dado vencido vale mais que uma tela de erro.
        if (salvo && !controle.signal.aborted) return { dados: salvo.dados, origem: "offline" as const };
        throw erro;
      })
      .finally(() => {
        if (emVoo.get(chave)?.controle === controle) emVoo.delete(chave);
      });
    voo = { promessa, controle, interessados: 0 };
    emVoo.set(chave, voo);
  }

  const atual = voo;
  atual.interessados++;
  if (!signal) return atual.promessa as Promise<Resultado<T>>;

  // Quem desiste sai sozinho; a requisição só é abortada quando ninguém mais espera.
  return new Promise((resolver, rejeitar) => {
    const desistir = () => {
      rejeitar(signal.reason);
      if (--atual.interessados === 0) {
        emVoo.delete(chave);
        atual.controle.abort();
      }
    };
    signal.addEventListener("abort", desistir, { once: true });
    atual.promessa
      .then((r) => resolver(r as Resultado<T>), rejeitar)
      .finally(() => signal.removeEventListener("abort", desistir));
  });
}

/** Só para testes. */
export function esquecer() {
  memoria.clear();
  emVoo.clear();
}
