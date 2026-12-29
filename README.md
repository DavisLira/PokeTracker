# PokeTracker

Site para organizar, sortear, acompanhar e comparar um desafio de Pokémon FireRed entre amigos.

1. Alguém cria a sala, escolhe as regras e manda o convite.
2. Todos colocam pokémon na **Urna**, inclusive ruins para atrapalhar.
3. O sorteio é ao vivo: cada um sorteia o inicial, depois o segundo, e assim por diante. No fim, o dono da sala clica em “Continuar” e o desafio começa.
4. Durante o jogo, cada um marca capturas, time, insígnias, mortes e pokémon de HM. Quem joga em emulador pode enviar o save para preencher quase tudo de uma vez; os outros preenchem à mão. Todos veem a comparação lado a lado.
5. Quem zerar a Elite primeiro ganha.

Em qualquer fase, cada um pode sair da sala. O dono também pode expulsar alguém, passar a sala para outra pessoa e excluir a sala.

## Como funciona

Um serviço só, em TypeScript: um servidor Node (Hono) entrega o site (React + Vite), a API e os avisos ao vivo, e guarda tudo em um arquivo SQLite.

| Pasta | O que tem |
| --- | --- |
| `shared/firered.ts` | Linhas evolutivas, tiers, onde encontrar, HMs e level cap. Para mudar um tier, troque o número aqui. |
| `shared/rules.ts` | Contas da Urna: quantos cabem por pessoa e a divisão de tiers. |
| `shared/save.ts` | Leitura do save do FireRed (`.sav`, `.srm` ou `.sps`): prévia no navegador e registro no servidor, que não guarda o arquivo. |
| `shared/gamedata.ts` | Nomes de golpes, itens, habilidades e lugares, e atributos base, tirados do jogo. |
| `server/draft.ts` | O sorteio. |
| `server/hand.ts` | O que cada um preenche à mão no lugar do save. |
| `server/room.ts` | Todas as regras da sala e da run. |
| `src/` | As telas. |

O resultado do sorteio é definido no servidor quando ele começa, e cada clique revela o próximo. Isso garante que a divisão sempre fecha (tiers iguais, ninguém com dois Eevees), e o resultado não é enviado aos navegadores antes da hora.

## Rodar no computador

Precisa do Node 22.18 ou mais novo.

```sh
npm install
npm run dev        # site em http://localhost:5173
npm test
npm run typecheck
```

## Publicar na Railway

O `Dockerfile` já basta para o build. No serviço criado a partir deste repositório:

1. **Volume:** anexe um volume em `/data`. É onde fica o banco. Sem volume, o servidor se recusa a iniciar, para não perder os dados a cada deploy.
2. **Domínio:** em *Settings → Networking*, gere o domínio `poketracker.up.railway.app`.
3. **Economia:** em *Settings → Deploy*, ligue *Serverless*. O serviço dorme quando ninguém está com o site aberto e acorda no próximo acesso.
4. **Healthcheck (opcional):** `/api/health`.

Mantenha uma réplica só: o banco e os avisos ao vivo ficam em um único servidor.

### Alguém esqueceu a senha

As contas não têm e-mail. No terminal do serviço (`railway ssh`), gere uma senha nova:

```sh
node server/reset-senha.ts nome-do-usuario
```

## Créditos

Projeto de fãs, sem ligação com a Nintendo, a Game Freak ou a The Pokémon Company. Dados conferidos em [pret/pokefirered](https://github.com/pret/pokefirered), tiers baseados na [lista da Smogon](https://www.smogon.com/ingame/guides/adv_frlg_ingametiers) e sprites do [PokeAPI](https://github.com/PokeAPI/sprites).
