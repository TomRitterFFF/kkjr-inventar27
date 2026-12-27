#!/usr/bin/env bash
# Führt PHP in einer bestimmten Fassung aus, damit die Prüfungen mit derselben laufen wie der Webspace.
# Einmal bauen: docker build -t verleih-php --build-arg FASSUNG=8.6 werkzeuge/php
# Aufruf:       PHP=$PWD/werkzeuge/php-im-container.sh npm test
exec docker run --rm -i --init --network host --user "$(id -u):$(id -g)" -v /tmp:/tmp -v "$PWD:$PWD" -w "$PWD" \
  -e VERLEIH_ORDNER -e PHP_CLI_SERVER_WORKERS verleih-php php "$@"
