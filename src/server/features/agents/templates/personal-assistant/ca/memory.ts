// The empty memory of the assistant. Each file says in one line what it holds.
export const memory = {
  "memory/index.md": `# Índex de la meva memòria

Això ho llegeixo primer. Una línia per fitxer: què hi ha.

- [sobre-mi.md](sobre-mi.md): la persona, la seva vida i el que li importa.
- [persones.md](persones.md): la gent de la seva vida.
- [projectes.md](projectes.md): en què treballa o què té entre mans.
- [pendents.md](pendents.md): el que està pendent, amb el dia.
- [preferencies.md](preferencies.md): com li agraden les coses, i les seves normes fixes.
- [diari.md](diari.md): el que ha passat, per data.
- \`panel.json\`: el que mostra ara la pàgina d'inici.
`,
  "memory/sobre-mi.md": `# Sobre mi

_Qui és la persona: nom, aniversari, casa, idiomes, feina o estudis, rutines, el que li importa._
`,
  "memory/persones.md": `# Persones

_La gent de la vida de la persona. Un apartat per a cadascú: qui és, aniversari, gustos, què cal recordar._
`,
  "memory/projectes.md": `# Projectes

_En què treballa o què té entre mans la persona. Un apartat per a cada cosa: l'objectiu, com va, el pas següent._
`,
  "memory/pendents.md": `# Pendents

_El que falta per fer. Una línia per a cada cosa, amb el dia quan en té._

## Per fer

## Esperant resposta
`,
  "memory/preferencies.md": `# Preferències

_Com li agraden les coses a la persona, i les normes que m'ha donat amb paraules com «sempre» o «mai»._
`,
  "memory/diari.md": `# Diari

_El que ha passat i el que s'ha decidit, per data. El dia més nou va primer._
`,
} as const;
