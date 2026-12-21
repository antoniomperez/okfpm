# CLI commands

One concept per command. Every command accepts `-h, --help`.

* [okfpm validate](validate.md) - Check a bundle against the OKF structural rules.
* [okfpm pack](pack.md) - Pack a bundle into a deterministic .tgz archive.
* [okfpm push](push.md) - Pack a bundle and publish it to an OCI registry.
* [okfpm pull](pull.md) - Download a bundle from an OCI registry and extract it.
* [okfpm inspect](inspect.md) - Show the metadata of a published bundle without downloading it.
* [okfpm init](init.md) - Prepare a project to install OKF bundles in .okf/ and to write its own.
* [okfpm add](add.md) - Add a bundle to the project and install it.
* [okfpm remove](remove.md) - Remove a bundle from the project.
* [okfpm install](install.md) - Install the bundles of okfpm.yaml.
* [okfpm update](update.md) - Install the newest versions the requirements allow.
* [okfpm outdated](outdated.md) - List the bundles with newer versions in their registry.
* [okfpm list](list.md) - List the bundles of the project and the versions installed.
* [okfpm verify](verify.md) - Check that the installed bundles are present and unmodified.
