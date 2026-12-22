// The question of the app, to try: an answer shows what follows, and it can be asked again.
export function startAsk(): void {
  const card = document.querySelector<HTMLElement>("[data-ask]");
  const question = document.querySelector<HTMLElement>('[data-ask-part="question"]');
  const done = document.querySelector<HTMLElement>('[data-ask-part="done"]');
  if (card === null || question === null || done === null) return;
  for (const part of document.querySelectorAll<HTMLElement>("[data-ask-try]")) part.hidden = false;
  card.addEventListener("click", (event) => {
    const answer = (event.target as Element).closest<HTMLElement>("[data-answer]")?.dataset["answer"];
    if (answer === undefined) return;
    const again = answer === "again";
    question.hidden = !again;
    done.hidden = again;
    for (const said of done.querySelectorAll<HTMLElement>("[data-said]"))
      said.hidden = said.dataset["said"] !== answer;
    // The pressed button is gone, so the keyboard goes on from the button that took its place. A
    // screen reader reads what happened as the description of that button.
    const next = card.querySelector<HTMLElement>(again ? '[data-answer="yes"]' : '[data-answer="again"]');
    if (!again) next?.setAttribute("aria-describedby", `ask-${answer}`);
    next?.focus({ preventScroll: true });
  });
}
