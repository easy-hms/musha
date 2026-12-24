# Easy HMS Local

**Optometry practice software that runs on your clinic's own computer.**

Easy HMS Local manages patients and appointments, eye exams and prescriptions, billing, dispensing, and lab orders. One computer in the clinic hosts it. Staff use it in a browser over the clinic network, and patient records never leave that computer.

Easy HMS comes in two editions, named in Shona:

- **Musha** (the homestead), this repository: the local-only edition. Like a homestead, the clinic is a self-contained unit where daily life and care happen independently under one roof.
- **Dunhu** (the district), planned: the remote-sync edition. It widens the scope to a connected region, where several clinics share resources and stay linked.

![The Easy HMS Local clinic overview, showing today's appointments and the visits that need action](docs/images/overview.png)

See [what Easy HMS Local does](docs/getting-started/features.md) for the full list of features.

## Download

| Clinic host | Download |
| --- | --- |
| Windows, 64-bit | [Windows setup ZIP](https://github.com/2wce/easy-hms-local/releases/latest/download/easy-hms-local-windows-amd64.zip) |
| Linux, 64-bit Intel or AMD | [Linux setup archive](https://github.com/2wce/easy-hms-local/releases/latest/download/easy-hms-local-linux-amd64.tar.gz) |
| macOS 13 or later | [Apple silicon](https://github.com/2wce/easy-hms-local/releases/latest/download/easy-hms-local-macos-arm64.pkg) · [Intel](https://github.com/2wce/easy-hms-local/releases/latest/download/easy-hms-local-macos-amd64.pkg) |

macOS downloads appear once a release includes notarized packages. Each [release](https://github.com/2wce/easy-hms-local/releases/latest) lists its notes, files, and checksums.

## Documentation

Start with [Installation](docs/getting-started/installation.md). The [documentation index](docs/README.md) lists every guide:

- **Clinics:** [see the features](docs/getting-started/features.md), [install Easy HMS Local](docs/getting-started/installation.md), [run a pilot](docs/getting-started/pilot-checklist.md), and [administer the clinic](docs/clinic/administration.md).
- **Host operators:** [deploy on the clinic network](docs/hosting/lan-deployment.md), [use the desktop console](docs/hosting/desktop-console.md), [upgrade](docs/hosting/upgrading.md), and [troubleshoot](docs/hosting/troubleshooting.md).
- **Contributors:** [set up a development environment](docs/contributing/development.md), then read [testing](docs/contributing/testing.md) and the [architecture decisions](docs/architecture/decisions.md).

## Contributing

Contributions are welcome. Read the [contributing guide](CONTRIBUTING.md) before opening a pull request. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Security vulnerabilities

Please do not report security issues in public issues. Follow the [security policy](SECURITY.md) instead.

## License

Easy HMS Local is free software, licensed under the [GNU Affero General Public License v3.0](LICENSE). If you run a modified version for other people, the AGPL requires you to offer them its source code.

The web app began from the Laravel for Go application skeleton. Its MIT notice is kept in [`apps/web/LICENSE.md`](apps/web/LICENSE.md).
