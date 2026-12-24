FROM jumpserver/lina-base:20261223_124502 AS stage-build

WORKDIR /data

# Check the dependencies installed in lina-base before replacing its manifests.
RUN sha256sum package.json yarn.lock .yarnrc.yml > /tmp/lina-base.sha256
COPY package.json yarn.lock .yarnrc.yml ./
RUN --mount=type=cache,target=/root/.yarn/berry/cache,id=lina-yarn-cache \
    if [ -s node_modules/.yarn-state.yml ] && sha256sum --status -c /tmp/lina-base.sha256; then \
        echo "Reusing dependencies from lina-base"; \
    else \
        yarn install --immutable; \
    fi

COPY . .
ARG VERSION
ENV VERSION=$VERSION
RUN sed -i "s@version-dev@${VERSION}@g" src/layout/components/NavHeader/About.vue \
    && yarn build:prod \
    && cp -r /data/lina /opt/lina
