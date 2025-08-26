import * as net from 'net';
import * as url from 'url';
import * as dns from 'dns';
import { promisify } from 'util';

const dnsLookup = promisify(dns.lookup);

// Private IP ranges
const PRIVATE_IP_RANGES = [
  { start: '10.0.0.0', end: '10.255.255.255' },
  { start: '172.16.0.0', end: '172.31.255.255' },
  { start: '192.168.0.0', end: '192.168.255.255' },
  { start: '127.0.0.0', end: '127.255.255.255' },
  { start: '169.254.0.0', end: '169.254.255.255' },
  { start: '::1', end: '::1' }, // IPv6 localhost
  { start: 'fc00::', end: 'fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff' }, // IPv6 private
];

// Blocked domains
const BLOCKED_DOMAINS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  '169.254.169.254', // AWS metadata endpoint
];

// Blocked protocols
const BLOCKED_PROTOCOLS = [
  'file:',
  'gopher:',
  'ftp:',
  'ssh:',
  'telnet:',
  'dict:',
  'ldap:',
  'jar:',
];

export class SSRFProtection {
  private static ipToNumber(ip: string): bigint {
    if (net.isIPv4(ip)) {
      const parts = ip.split('.');
      return BigInt(
        (parseInt(parts[0]) << 24) |
          (parseInt(parts[1]) << 16) |
          (parseInt(parts[2]) << 8) |
          parseInt(parts[3])
      );
    } else if (net.isIPv6(ip)) {
      // Simplified IPv6 comparison
      return BigInt('0x' + ip.replace(/:/g, ''));
    }
    return BigInt(0);
  }

  private static isPrivateIP(ip: string): boolean {
    const ipNum = this.ipToNumber(ip);

    for (const range of PRIVATE_IP_RANGES) {
      const startNum = this.ipToNumber(range.start);
      const endNum = this.ipToNumber(range.end);

      if (ipNum >= startNum && ipNum <= endNum) {
        return true;
      }
    }

    return false;
  }

  private static isBlockedDomain(hostname: string): boolean {
    const lowerHost = hostname.toLowerCase();
    return BLOCKED_DOMAINS.some(
      (blocked) => lowerHost === blocked || lowerHost.endsWith(`.${blocked}`)
    );
  }

  private static isBlockedProtocol(protocol: string): boolean {
    return BLOCKED_PROTOCOLS.includes(protocol.toLowerCase());
  }

  public static async validateUrl(
    inputUrl: string
  ): Promise<{ safe: boolean; reason?: string }> {
    try {
      // Parse URL
      const parsedUrl = new url.URL(
        inputUrl.startsWith('http') ? inputUrl : `https://${inputUrl}`
      );

      // Check protocol
      if (this.isBlockedProtocol(parsedUrl.protocol)) {
        return {
          safe: false,
          reason: `Blocked protocol: ${parsedUrl.protocol}`,
        };
      }

      // Check hostname
      if (this.isBlockedDomain(parsedUrl.hostname)) {
        return { safe: false, reason: `Blocked domain: ${parsedUrl.hostname}` };
      }

      // Check for IP address in hostname
      if (net.isIP(parsedUrl.hostname)) {
        if (this.isPrivateIP(parsedUrl.hostname)) {
          return { safe: false, reason: 'Private IP address not allowed' };
        }
      } else {
        // Resolve hostname to IP
        try {
          const { address } = await dnsLookup(parsedUrl.hostname);
          if (this.isPrivateIP(address)) {
            return { safe: false, reason: 'Domain resolves to private IP' };
          }
        } catch {
          // DNS resolution failed - could be intentional attack
          return { safe: false, reason: 'DNS resolution failed' };
        }
      }

      // Check for unusual ports
      const port = parsedUrl.port ? parseInt(parsedUrl.port) : null;
      if (port && (port < 80 || (port > 443 && port < 8000) || port > 9000)) {
        return { safe: false, reason: `Unusual port: ${port}` };
      }

      return { safe: true };
    } catch (error) {
      return {
        safe: false,
        reason: `Invalid URL: ${(error as Error).message}`,
      };
    }
  }

  public static sanitizeTitle(title: string): string {
    // Remove any HTML tags
    const withoutTags = title.replace(/<[^>]*>/g, '');

    // Escape special characters
    const escaped = withoutTags
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;');

    // Limit length
    return escaped.substring(0, 200);
  }
}
