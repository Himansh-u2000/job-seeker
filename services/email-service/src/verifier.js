// SMTP verfication module: resolve MX, issue RCPT TO, catch response

const dns = require('dns').promises;
const { createConnection } = require('net');

async function verifySMTP(targetEmail, fromDomain = 'gmail.com', timeout = 5000) {
  const [, domain] = targetEmail.split('@');
  const mxRecords = await dns.resolveMx(domain);
  if (!mxRecords || mxRecords.length === 0) return { status: 'invalid', reason: 'no-mx' };

  const mxHost = mxRecords.sort((a, b) => a.priority - b.priority)[0].exchange;

  return new Promise((resolve) => {
    try {
      const client = createConnection(25, mxHost);
      let step = 0;
      let result = { status: 'risky', reason: 'timeout' };

      const timer = setTimeout(() => {
        client.destroy();
        resolve(result);
      }, timeout);

      client.on('connect', () => {});

      client.on('data', (data) => {
        const response = data.toString();
        const code = parseInt(response.substring(0, 3), 10);
        if (isNaN(code)) return;

        if (step === 0 && code >= 200) {
          client.write(`HELO ${fromDomain}\r\n`);
          step = 1;
        } else if (step === 1 && code >= 200) {
          client.write(`MAIL FROM:<test@${fromDomain}>\r\n`);
          step = 2;
        } else if (step === 2 && code >= 200) {
          client.write(`RCPT TO:<${targetEmail}>\r\n`);
          step = 3;
        } else if (step === 3) {
          clearTimeout(timer);
          if (code === 250) result = { status: 'verified' };
          else if (code >= 550) result = { status: 'invalid', code };
          else result = { status: 'risky', code };
          client.write('QUIT\r\n');
          client.end();
          resolve(result);
        }
      });

      client.on('error', () => {
        clearTimeout(timer);
        resolve({ status: 'risky', reason: 'error' });
      });

      client.on('end', () => {
        clearTimeout(timer);
        resolve(result);
      });
    } catch (err) {
      resolve({ status: 'risky', reason: err.message });
    }
  });
}

module.exports = { verifySMTP };
