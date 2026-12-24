/** Fixed wording on the Home tab. Anything about the person's skin comes from their own scan and answers. */
export const home = {
  focus: { eyebrow: 'Today’s skin focus', title: 'Build a steady routine', body: 'Small daily steps help your skin feel its best.' },
  note: { title: 'Daily SPF helps protect your skin barrier.', body: 'Make it the last step in your morning routine.' },
  /** Home shows the morning routine with shorter labels than the Routine tab; ids match `routine.steps`. */
  morningChecklist: [
    { id: 'm-cleanse', label: 'Cleanse' },
    { id: 'm-treat', label: 'Treat' },
    { id: 'm-nourish', label: 'SPF' },
  ],
  /** Shown from 5 pm. A retinol serum moves the treat step to the evening (`e-treat`). */
  eveningChecklist: [
    { id: 'e-cleanse', label: 'Cleanse' },
    { id: 'e-treat', label: 'Treat' },
    { id: 'e-moisturise', label: 'Moisturize' },
  ],
};
