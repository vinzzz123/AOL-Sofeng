import type { SupabaseClient } from '@supabase/supabase-js';
import { RATE_LIMITS } from '@/config/constants';
import type { RateLimitScope } from '@/domain/types';
import type { RateLimitCheckResult, RateLimitRepository } from './contracts';

export class SupabaseRateLimitRepository implements RateLimitRepository {
  constructor(private readonly adminClient: SupabaseClient) {}

  async countInWindow(
    scope: RateLimitScope,
    subjectKey: string,
    windowMs: number,
  ): Promise<number> {
    const cutoffIso = new Date(Date.now() - windowMs).toISOString();
    const { count, error } = await this.adminClient
      .from('rate_limit_events')
      .select('id', { count: 'exact', head: true })
      .eq('scope', scope)
      .eq('subject_key', subjectKey)
      .gte('created_at', cutoffIso);

    if (error) {
      throw new Error(`Gagal mengecek rate limit: ${error.message}`);
    }

    return count ?? 0;
  }

  async getLatestEventAt(scope: RateLimitScope, subjectKey: string): Promise<string | null> {
    const { data, error } = await this.adminClient
      .from('rate_limit_events')
      .select('created_at')
      .eq('scope', scope)
      .eq('subject_key', subjectKey)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal membaca timestamp rate limit: ${error.message}`);
    }

    return data ? (data.created_at as string) : null;
  }

  async recordEvent(scope: RateLimitScope, subjectKey: string): Promise<void> {
    const { error } = await this.adminClient.from('rate_limit_events').insert({
      scope,
      subject_key: subjectKey,
    });

    if (error) {
      throw new Error(`Gagal mencatat event rate limit: ${error.message}`);
    }
  }
}

export class InMemoryRateLimitRepository implements RateLimitRepository {
  private readonly events: Array<{ scope: RateLimitScope; subjectKey: string; createdAtMs: number }> = [];

  constructor(private readonly nowFn: () => number = () => Date.now()) {}

  async countInWindow(
    scope: RateLimitScope,
    subjectKey: string,
    windowMs: number,
  ): Promise<number> {
    const cutoff = this.nowFn() - windowMs;
    return this.events.filter(
      (event) =>
        event.scope === scope &&
        event.subjectKey === subjectKey &&
        event.createdAtMs >= cutoff,
    ).length;
  }

  async getLatestEventAt(scope: RateLimitScope, subjectKey: string): Promise<string | null> {
    let latest: number | null = null;
    for (const event of this.events) {
      if (event.scope === scope && event.subjectKey === subjectKey) {
        if (latest === null || event.createdAtMs > latest) {
          latest = event.createdAtMs;
        }
      }
    }
    return latest === null ? null : new Date(latest).toISOString();
  }

  async recordEvent(scope: RateLimitScope, subjectKey: string): Promise<void> {
    this.events.push({
      scope,
      subjectKey,
      createdAtMs: this.nowFn(),
    });
  }
}

export async function checkReportDailyLimit(
  repo: RateLimitRepository,
  subjectKey: string,
): Promise<RateLimitCheckResult> {
  const count = await repo.countInWindow(
    'report_daily',
    subjectKey,
    RATE_LIMITS.reportWindowMs,
  );
  const limit = RATE_LIMITS.reportsPerPhonePerDay;
  const allowed = count < limit;

  return {
    allowed,
    count,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: allowed ? 0 : Math.ceil(RATE_LIMITS.reportWindowMs / 1000),
  };
}

export async function checkAndConsumeOtpLimit(
  repo: RateLimitRepository,
  phone: string,
  nowMs: number = Date.now(),
): Promise<RateLimitCheckResult> {
  const latestIso = await repo.getLatestEventAt('otp_request', phone);
  if (latestIso) {
    const elapsedSeconds = (nowMs - Date.parse(latestIso)) / 1000;
    if (elapsedSeconds < RATE_LIMITS.otpCooldownSeconds) {
      const waitSeconds = Math.max(1, Math.ceil(RATE_LIMITS.otpCooldownSeconds - elapsedSeconds));
      const count = await repo.countInWindow('otp_request', phone, RATE_LIMITS.otpWindowMs);
      return {
        allowed: false,
        count,
        remaining: Math.max(0, RATE_LIMITS.otpRequestsPerPhoneWindow - count),
        retryAfterSeconds: waitSeconds,
      };
    }
  }

  const count = await repo.countInWindow('otp_request', phone, RATE_LIMITS.otpWindowMs);
  const limit = RATE_LIMITS.otpRequestsPerPhoneWindow;
  if (count >= limit) {
    return {
      allowed: false,
      count,
      remaining: 0,
      retryAfterSeconds: Math.ceil(RATE_LIMITS.otpWindowMs / 1000),
    };
  }

  await repo.recordEvent('otp_request', phone);
  return {
    allowed: true,
    count: count + 1,
    remaining: Math.max(0, limit - (count + 1)),
    retryAfterSeconds: 0,
  };
}
