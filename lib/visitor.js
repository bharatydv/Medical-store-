// Works out which visitor a request came from, for the sign-in limit.
const net = require('net');
const LOCAL = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd])/i;

function visitor(req) {
  let ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/i, '');
  // Trust the forwarded address only from a proxy on this machine or private network.
  // The last entry is the one that proxy added. Earlier ones can be faked.
  if (LOCAL.test(ip)) {
    const f = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim().replace(/^::ffff:/i, '');
    if (net.isIP(f)) ip = f;
  }
  if (!net.isIPv6(ip)) return ip;
  // One IPv6 connection usually owns a whole /64, so count that as one visitor.
  const [a, b] = ip.toLowerCase().split('::'), head = a ? a.split(':') : [];
  const tail = b ? b.split(':') : [];
  const full = b === undefined ? head : [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail];
  return full.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':');
}
module.exports = { visitor };
