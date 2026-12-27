export const metrics = {
  startedAt: Date.now(),
  requests: 0,
  byStatus: new Map<number, number>(),
  byRoute: new Map<string, number>(),
  record(route: string, status: number) {
    this.requests += 1;
    this.byStatus.set(status, (this.byStatus.get(status) ?? 0) + 1);
    this.byRoute.set(route, (this.byRoute.get(route) ?? 0) + 1);
  },
  snapshot() {
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      requestsTotal: this.requests,
      byStatus: Object.fromEntries(this.byStatus),
      byRoute: Object.fromEntries(this.byRoute),
    };
  },
};
