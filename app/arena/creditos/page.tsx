import Link from "next/link";

export const metadata = { title: "Créditos da Arena · Cronoverso" };

const MODELOS = [
  { heroi: "Homem-Aranha", modelo: "Swing Animation Spider-Man (Tobey Maguire), com a animação de balanço", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Homem de Ferro", modelo: "Iron Man (Fortnite x Marvel)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Capitão América", modelo: "Capitan America (idle)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Capitão América (escudo)", modelo: "Escudo Capitán América", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Thor", modelo: "Thor (texturizado e riggado)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Hulk", modelo: "Cartoonic Hulk (texturizado e riggado)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Optimus Prime", modelo: "Optimus Prime Style 2007 Bayformers (corpo e transformação)", autor: "não informado no arquivo", fonte: "", licenca: "não informada" },
  { heroi: "Optimus Prime (canhão, machado e animações)", modelo: "Transformers Eternal War Optimus Prime", autor: "OrangeSauceu", fonte: "https://sketchfab.com/3d-models/transformers-eternal-war-optimus-prime-756a777b214c4405a62c425f0992264d", licenca: "CC-BY-4.0" },
];

/** Animações: pacotes do Mixamo (Adobe), convertidos para clipes compactos e religados a cada herói. */
const ANIMACOES = "Pro Sword and Shield, Pro Magic, Locomotion e Capoeira (Mixamo / Adobe)";

export default function Creditos() {
  return (
    <div className="pagina ar-credits">
      <p><Link href="/arena">← Voltar à Arena</Link></p>
      <h1>Créditos da Arena de Heróis</h1>
      <p>
        A Arena é um projeto de fã, sem fins comerciais. Os heróis são Homem de Ferro, Homem-Aranha, Capitão América, Thor, Hulk e Optimus Prime,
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
      <h2>Animações</h2>
      <p>{ANIMACOES}. Os golpes, o salto, a investida, o agarrão, a palmada e o rugido do Hulk usam clipes do jogo &quot;The Hulk&quot; (2003) e do Mixamo.</p>
      <p>
        This work is based on &quot;<a href="https://sketchfab.com/3d-models/the-hulk-2003-video-game-fmv-tex-and-anims-e670eaa8f7c447e886bf538c05d45f2c" rel="noopener noreferrer" target="_blank">The Hulk 2003: Video Game | FMV Tex And Anims</a>&quot;
        by <a href="https://sketchfab.com/TurkishDude" rel="noopener noreferrer" target="_blank">TurkishDude</a> licensed under{" "}
        <a href="http://creativecommons.org/licenses/by/4.0/" rel="noopener noreferrer" target="_blank">CC-BY-4.0</a>. Só as animações foram usadas, convertidas para o esqueleto do Hulk da Arena.
      </p>
      <p>Os arquivos originais não vão para o repositório; só os clipes convertidos (<code>public/models/arena/anims/clips.json</code>). Cada clipe usado está listado em <code>tools/anims/selecao.json</code>.</p>
      <p>
        Optimus Prime: o corpo, a transformação em caminhão e a textura vêm do modelo 2007 Bayformers; o canhão, o machado e as animações de andar, correr, atirar e golpear vêm de
        &quot;<a href="https://sketchfab.com/3d-models/transformers-eternal-war-optimus-prime-756a777b214c4405a62c425f0992264d" rel="noopener noreferrer" target="_blank">Transformers Eternal War Optimus Prime</a>&quot;
        by OrangeSauceu, licensed under <a href="http://creativecommons.org/licenses/by/4.0/" rel="noopener noreferrer" target="_blank">CC-BY-4.0</a>, convertidos para o esqueleto de 2007. Transformers é marca da Hasbro; projeto de fã, sem ligação com os titulares.
      </p>
      <h2>Sons</h2>
      <p>
        Os efeitos de arma e habilidade vêm de faixas baixadas de bancos de áudio gratuitos (Pixabay e Freesound: dragon-studio, yodguard, universfield,
        benvibrant, zenosounds, daviddumaisaudio e outros). Licença: conforme a página de origem de cada faixa; a confirmação por arquivo ainda está pendente.
        Passos, o laser do repulsor, o crítico, o bloqueio pesado e o estrondo do Mjölnir usam também o pacote <a href="https://kenney.nl" rel="noopener noreferrer" target="_blank">Impact Sounds / Sci-fi Sounds da Kenney</a> (CC0, domínio público).
        Trilhas: tema do lobby (nastelbom), fanfare de vitória (thesilentthunder) e música de derrota (sonic289), também de bancos gratuitos; licença conforme a página de origem, ainda a confirmar.
        Optimus Prime: motor do caminhão (spinopel), transformação, passos do andador de três pernas, swooshes e &quot;transformers sound&quot; (freesound_community), mais impactos e lasers da Kenney, gerados por <code>tools/audio/optimus.py</code>.
        Os originais não entram no repositório; só os cortes normalizados em <code>public/audio/</code>, gerados por <code>tools/audio/processar.mjs</code>.
      </p>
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
