# Built with the repository root as the Docker context (dockerContextDir in .actor/actor.json), so
# the Actor can use the shared code next to it. Node 24 runs the TypeScript sources directly.
FROM apify/actor-node:24@sha256:279c4598e57165c6a0c1be08059749258e80a6e1cbd12b8f62a172b13b8bb181

COPY --chown=myuser:myuser package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && npm cache clean --force \
    && node --version

COPY --chown=myuser:myuser shared ./shared
COPY --chown=myuser:myuser actors/dutch-neighbourhood-figures/src ./actors/dutch-neighbourhood-figures/src

CMD ["node", "--disable-warning=ExperimentalWarning", "actors/dutch-neighbourhood-figures/src/main.ts"]
