<?php
/**
 * RDT Video Downloader - Shared HTTP Helpers
 */

/**
 * Enables TLS certificate verification, pointing cURL at the system CA bundle
 * when PHP has none configured.
 */
function rdt_curl_secure($ch) {
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);

    if (ini_get('curl.cainfo') || getenv('SSL_CERT_FILE')) {
        return;
    }
    $bundles = [
        '/etc/pki/tls/certs/ca-bundle.crt',   // Amazon Linux (Vercel), RHEL
        '/etc/ssl/certs/ca-certificates.crt', // Debian, Ubuntu, Alpine
        '/etc/ssl/cert.pem',                  // macOS, BSD
    ];
    foreach ($bundles as $bundle) {
        if (@is_readable($bundle)) {
            curl_setopt($ch, CURLOPT_CAINFO, $bundle);
            return;
        }
    }
}

/**
 * True only for http(s) URLs on reddit.com, redd.it or their subdomains.
 */
function rdt_is_reddit_url($url) {
    if (!is_string($url) || preg_match('/[\x00-\x20\x7f\\\\]/', $url)) {
        return false;
    }
    $parts = parse_url($url);
    if (!$parts || isset($parts['user']) || isset($parts['pass']) || isset($parts['port'])) {
        return false;
    }
    return in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
        && preg_match('/^([a-z0-9-]+\.)*(reddit\.com|redd\.it)$/i', $parts['host'] ?? '') === 1;
}
