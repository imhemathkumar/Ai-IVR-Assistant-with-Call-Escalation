// Metrics tracking for escalation system
export type EscalationMetrics = {
  totalEscalations: number
  manualEscalations: number
  automaticEscalations: number
  resolutionRate: number
  averageResponseTime: number
  languageDistribution: Record<string, number>
  escalationReasons: Record<string, number>
}

export class MetricsCollector {
  private storageKey = "escalation:metrics"

  getMetrics(): EscalationMetrics {
    try {
      const data = localStorage.getItem(this.storageKey)
      return data ? JSON.parse(data) : this.getDefaultMetrics()
    } catch {
      return this.getDefaultMetrics()
    }
  }

  private getDefaultMetrics(): EscalationMetrics {
    return {
      totalEscalations: 0,
      manualEscalations: 0,
      automaticEscalations: 0,
      resolutionRate: 0,
      averageResponseTime: 0,
      languageDistribution: {},
      escalationReasons: {},
    }
  }

  recordEscalation(type: "manual" | "automatic", language: string, reason?: string): void {
    const metrics = this.getMetrics()
    metrics.totalEscalations++

    if (type === "manual") {
      metrics.manualEscalations++
    } else {
      metrics.automaticEscalations++
    }

    // Track language distribution
    metrics.languageDistribution[language] = (metrics.languageDistribution[language] || 0) + 1

    // Track reasons
    if (reason) {
      metrics.escalationReasons[reason] = (metrics.escalationReasons[reason] || 0) + 1
    }

    this.saveMetrics(metrics)
  }

  recordResolution(resolutionTime: number): void {
    const metrics = this.getMetrics()
    const total = metrics.totalEscalations || 1
    metrics.averageResponseTime = (metrics.averageResponseTime * (total - 1) + resolutionTime) / total
    this.saveMetrics(metrics)
  }

  private saveMetrics(metrics: EscalationMetrics): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(metrics))
    } catch (e) {
      console.error("[v0] Failed to save metrics:", e)
    }
  }
}

export function getMetricsCollector(): MetricsCollector {
  return new MetricsCollector()
}
