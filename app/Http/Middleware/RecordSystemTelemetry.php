<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lightweight rolling traffic and error recorder for the technician monitor.
 * Stores minute-bucket counts and recent 5xx incidents in Cache so health and
 * outage telemetry requires no extra database writes per request.
 */
class RecordSystemTelemetry
{
    public const BUCKET_PREFIX = 'telemetry:traffic:';
    public const ERRORS_KEY = 'telemetry:recent_errors';
    private const BUCKET_TTL_SECONDS = 4200; // 70 minutes for a 60-minute window
    private const MAX_RECENT_ERRORS = 25;

    public function handle(Request $request, Closure $next): Response
    {
        $startedAt = microtime(true);
        $response = $next($request);
        $durationMs = (int) round((microtime(true) - $startedAt) * 1000);

        $this->record($request, $response->getStatusCode(), $durationMs);

        return $response;
    }

    private function record(Request $request, int $status, int $durationMs): void
    {
        try {
            $path = ltrim($request->path(), '/');

            // Skip polling the technician monitor itself so viewing metrics
            // doesn't inflate traffic numbers.
            if (str_starts_with($path, 'technician/')) {
                return;
            }

            $bucketKey = self::BUCKET_PREFIX . now()->format('YmdHi');
            $bucket = Cache::get($bucketKey, [
                'requests' => 0,
                'sync_requests' => 0,
                'errors_4xx' => 0,
                'errors_5xx' => 0,
                'duration_ms_total' => 0,
            ]);

            $bucket['requests']++;
            $bucket['duration_ms_total'] += max(0, $durationMs);

            if (
                str_starts_with($path, 'sales/sync-')
                || str_starts_with($path, 'devices/')
                || str_starts_with($path, 'license/status')
            ) {
                $bucket['sync_requests']++;
            }

            if ($status >= 500) {
                $bucket['errors_5xx']++;
                $errors = Cache::get(self::ERRORS_KEY, []);
                array_unshift($errors, [
                    'at' => now()->toIso8601String(),
                    'method' => $request->method(),
                    'path' => '/' . $path,
                    'status' => $status,
                    'duration_ms' => $durationMs,
                ]);
                Cache::put(
                    self::ERRORS_KEY,
                    array_slice($errors, 0, self::MAX_RECENT_ERRORS),
                    self::BUCKET_TTL_SECONDS,
                );
            } elseif ($status >= 400) {
                $bucket['errors_4xx']++;
            }

            Cache::put($bucketKey, $bucket, self::BUCKET_TTL_SECONDS);
        } catch (\Throwable) {
            // Telemetry must never break normal application requests.
        }
    }
}
