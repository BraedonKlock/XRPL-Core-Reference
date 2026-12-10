# Transaction Reference data

These files hold the Transaction Reference shown at `/transactions`. They are separate from the generated C++ dataset in `public/data/`, and the Doxygen pipeline never reads or writes them.

| File                          | Content                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `source.json`                 | The xrpl-dev-portal commit the data was imported from, and the pinned rippled release used to check C++ links |
| `transaction-types.json`      | The transaction types documented on xrpl.org                                                                  |
| `pseudo-transactions.json`    | The pseudo-transaction types documented on xrpl.org                                                           |
| `common-fields.json`          | The common transaction fields                                                                                 |
| `result-codes.json`           | The result code categories and codes                                                                          |
| `LICENSE-xrpl-dev-portal.txt` | The MIT License notice for the JSON examples, which are copied from xrpl.org                                  |

## What is imported and what is written by hand

`npm run txref:import` reads a local checkout of [XRPLF/xrpl-dev-portal](https://github.com/XRPLF/xrpl-dev-portal) and of rippled, and rewrites the files above. It takes these values from the documentation source:

- names, official page URLs and `requiredAmendment` from each page;
- the JSON examples, exactly as written, with their headings or tab labels;
- common field types and the "Required?" column;
- result codes, in page order, and their deprecated, removed or internal-only status.

It takes the C++ mapping from rippled's `transactions.macro`, which requires each transactor to be a class `xrpl::<Name>`. Pseudo-transactions are aliases of `xrpl::Change`.

Descriptions are written by hand as short summaries of the official text. The import keeps existing descriptions and leaves new entries empty, which fails validation until someone writes them.

Some official examples are not valid JSON. The import removes only trailing commas and `//` comments, keeps everything else exactly as written, and records each change in the example's `normalizations`. An example with no top-level `TransactionType` gets that required field added as its first line, in the example's indentation, and that is recorded too. Nothing else is added. The `normalizations` are kept for maintenance only and are not shown on the site.

## Updating

```sh
git clone --depth 1 https://github.com/XRPLF/xrpl-dev-portal /tmp/xrpl-dev-portal
npm run txref:import -- --docs /tmp/xrpl-dev-portal
npx prettier --write transaction-reference
npm run txref:validate
```

`--rippled` defaults to `.cache/rippled`, which must be at the pinned release. Review the diff, write descriptions for any new entries, and check that changed descriptions still match the official text.

## Validation

`npm run txref:validate` (also run by `npm test`) checks every file against `contract/transaction-reference.js`. It also checks that:

- every example parses as a JSON object and its `TransactionType` matches the entry;
- every C++ symbol exists in the published dataset;
- `source.json` names the pinned rippled release;
- names and codes are unique, and the result code categories are complete and in order.
