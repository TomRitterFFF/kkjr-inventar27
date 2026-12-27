# PHP wie auf dem Webspace, nur für die Prüfungen
ARG FASSUNG=8.6
FROM php:${FASSUNG}-cli
RUN apt-get update -q && apt-get install -y -q libonig-dev && docker-php-ext-install -j4 mbstring
