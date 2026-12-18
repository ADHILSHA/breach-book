# GitHub Action

Breach Book runs in GitHub Actions, writes its findings as SARIF, sends them to the code scanning tab and fails the job on high findings. It only reads your code. It does not run the `--url` checks, because those need you to confirm you own the deployed app.

## Use it

```yaml
name: Breach Book

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  security-events: write   # to upload SARIF to code scanning

jobs:
  breach-book:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: ADHILSHA/breach-book@main
```

Pin to a release tag or commit once one exists, rather than `main`.

## Inputs

| Input | Default | What it does |
| --- | --- | --- |
| `path` | `.` | Folder to scan, relative to the repository root. |
| `fail-on` | `high` | Fail the job on findings at this level or above: `high`, `medium` or `none`. |
| `sarif-file` | `breach-book.sarif` | Where to write the SARIF file. |
| `upload-sarif` | `true` | Upload the SARIF file to code scanning. Needs `security-events: write`. Set it to `false` on private repositories without GitHub Advanced Security. |

## Outputs

| Output | What it holds |
| --- | --- |
| `sarif-file` | Path of the SARIF file. |
| `findings` | Number of findings in the scanned code. |

## What ends up in code scanning

One alert per finding, on the file and line, with the fix and links to the real cases behind the check. High checks show as errors and medium checks as warnings. No secret values or data rows are ever in the SARIF file, because the scanner never records them.
