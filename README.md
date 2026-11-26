# Scamdog (Conrad Challenge prototype)

Scamdog is a safety layer a bank builds into its app. It pauses risky payments
from older customers and asks a trusted contact to confirm them before money leaves.
Everything here is fictional: Lakeside Credit Union, Margaret, Lisa, and all payments.

## Run it
```
npm install
npm run dev      # open the link it prints
npm test         # run all tests
```

## Where things are
- `src/scamdog/`: the product (risk scoring, holds, security rules). All numbers are in `config.ts`.
  The bank may only use it through `src/scamdog/index.ts`; Scamdog never imports bank code.
- `src/bank/`: the fake bank, Lakeside Credit Union (balances, payees, moves money).
- `src/demo/`: wires everything together, plus the 4 scenario buttons.
- `src/tester/`: the false-hold tester (a batch of fictional normal and scam payments).
- `src/ui/`: the screens.

## Demo tips
- Use the +1h / +24h / +48h buttons to fast-forward the pretend clock (holds expire at 48h).
- "Reset demo" starts over with Margaret's original balance.
