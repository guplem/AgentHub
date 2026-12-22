// The empty memory of the assistant. Each file says in one line what it holds.
export const memory = {
  "memory/indice.md": `# Índice de mi memoria

Esto lo leo primero. Una línea por archivo: qué guarda.

- [sobre-mi.md](sobre-mi.md): la persona, su vida y lo que le importa.
- [personas.md](personas.md): la gente de su vida.
- [proyectos.md](proyectos.md): en qué está trabajando o qué tiene entre manos.
- [pendientes.md](pendientes.md): lo pendiente, con su día.
- [preferencias.md](preferencias.md): cómo le gustan las cosas, y sus normas fijas.
- [diario.md](diario.md): lo que ha pasado, por fecha.
- \`panel.json\`: lo que muestra ahora la página de inicio.
`,
  "memory/sobre-mi.md": `# Sobre mí

_Quién es la persona: nombre, cumpleaños, casa, idiomas, trabajo o estudios, rutinas, lo que le importa._
`,
  "memory/personas.md": `# Personas

_La gente de la vida de la persona. Un apartado para cada una: quién es, cumpleaños, gustos, qué recordar._
`,
  "memory/proyectos.md": `# Proyectos

_En qué está trabajando o qué tiene entre manos la persona. Un apartado para cada cosa: el objetivo, cómo va, el siguiente paso._
`,
  "memory/pendientes.md": `# Pendientes

_Lo que falta por hacer. Una línea para cada cosa, con su día cuando lo tiene._

## Por hacer

## Esperando respuesta
`,
  "memory/preferencias.md": `# Preferencias

_Cómo le gustan las cosas a la persona, y las normas que me ha dado con palabras como «siempre» o «nunca»._
`,
  "memory/diario.md": `# Diario

_Lo que ha pasado y lo que se ha decidido, por fecha. El día más reciente va primero._
`,
} as const;
