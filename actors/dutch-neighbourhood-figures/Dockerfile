# Built with the repository root as the Docker context (dockerContextDir in .actor/actor.json), so
# the Actor can use the shared code next to it. Node 24 runs the TypeScript sources directly.
FROM apify/actor-node:24

COPY --chown=myuser:myuser package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund \
    && npm cache clean --force \
    && node --version

COPY --chown=myuser:myuser shared ./shared
COPY --chown=myuser:myuser actors/dutch-neighbourhood-figures/src ./actors/dutch-neighbourhood-figures/src

CMD ["node", "--disable-warning=ExperimentalWarning", "actors/dutch-neighbourhood-figures/src/main.ts"]
