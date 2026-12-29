import Link from "next/link";

export const metadata = { title: "Créditos da Arena · Cronoverso" };

const MODELOS = [
  { heroi: "Homem-Aranha", modelo: "spiderverse miles", autor: "victoregwuatu731", fonte: "https://sketchfab.com/3d-models/spiderverse-miles-d5b3db27579b431d939737b85ab185c5", licenca: "CC BY 4.0" },
  { heroi: "Homem de Ferro", modelo: "Iron Man (Fortnite x Marvel)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Capitão América", modelo: "Capitan America (idle)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Capitão América (escudo)", modelo: "Escudo Capitán América", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Thor", modelo: "Thor (texturizado e riggado)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
];

export default function Creditos() {
  return (
    <div className="pagina ar-credits">
      <p><Link href="/arena">← Voltar à Arena</Link></p>
      <h1>Créditos da Arena de Heróis</h1>
      <p>
        A Arena é um projeto de fã, sem fins comerciais. Os heróis são Homem de Ferro, Homem-Aranha, Capitão América e Thor,
        com as mesmas fotos do Cronoverso. Sem ligação com os titulares dos personagens.
      </p>
      <table>
        <thead><tr><th>Herói</th><th>Modelo</th><th>Autor</th><th>Licença</th></tr></thead>
        <tbody>
          {MODELOS.map((m) => (
            <tr key={m.heroi}>
              <td>{m.heroi}</td>
              <td>{m.fonte ? <a href={m.fonte} rel="noopener noreferrer" target="_blank">{m.modelo}</a> : m.modelo}</td>
              <td>{m.autor}</td>
              <td>{m.licenca}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Agradecimentos</h2>
      <p>
        Aos autores da comunidade Sketchfab que publicaram modelos para uso livre, em especial <b>TheSitthikorn</b> e <b>CipherFilms</b>,
        e a toda a comunidade que compartilha o seu trabalho. A atribuição exata de cada arquivo está na tabela acima e será
        completada conforme a origem de cada modelo for confirmada.
      </p>
      <p>
        Os modelos foram convertidos para GLB, tiveram as texturas reduzidas e as animações originais removidas.
        Onde a licença consta como não informada, a origem precisa ser confirmada antes de publicar o jogo.
      </p>
    </div>
  );
}
