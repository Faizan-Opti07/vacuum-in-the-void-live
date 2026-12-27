/*
 * The practice target: a made-up server with the same well-known weak services as Metasploitable 2,
 * the training machine that Rapid7 publishes. Only text: there is no server and no working attack here.
 */

export const TARGET_IP = '10.10.24.66'
export const SCOPE = '10.10.24.66'

export interface Fix { text: string; right?: boolean; result: string }
export interface TargetService {
  port: number
  name: string
  version: string
  banner: string
  /** Gives a stranger control of the whole machine, so it has to be fixed to finish the lab. */
  critical?: boolean
  weakness: string
  fixes?: [Fix, Fix, Fix]
}

export const targetServices: TargetService[] = [
  { port: 21, name: 'ftp', version: 'vsftpd 2.3.4', banner: '220 (vsFTPd 2.3.4)', critical: true,
    weakness: 'In 2011 somebody replaced the download of this version with one that had a backdoor (CVE-2011-2523). It opens a root shell.',
    fixes: [
      { text: 'Hide the version in the banner', result: 'The backdoor is still there. Hiding a version only slows down a reader, not an attacker.' },
      { text: 'Install a clean, supported version from the official source and check its signature', right: true, result: 'vsftpd replaced by a signed, supported package. The backdoor is gone.' },
      { text: 'Move FTP to port 2100', result: 'A port scan finds it again in seconds.' },
    ] },
  { port: 22, name: 'ssh', version: 'OpenSSH 4.7p1 Debian 8ubuntu1', banner: 'SSH-2.0-OpenSSH_4.7p1 Debian-8ubuntu1', weakness: 'Very old, and the machine has accounts whose password is the same as the user name.' },
  { port: 23, name: 'telnet', version: 'Linux telnetd', banner: 'Ubuntu 8.04 · login:', weakness: 'Telnet sends everything as readable text, passwords too. SSH replaced it.' },
  { port: 25, name: 'smtp', version: 'Postfix smtpd', banner: '220 metasploitable.localdomain ESMTP Postfix (Ubuntu)', weakness: 'Answers questions about which user names exist.' },
  { port: 80, name: 'http', version: 'Apache httpd 2.2.8', banner: 'HTTP/1.1 200 OK · Server: Apache/2.2.8 (Ubuntu) DAV/2', weakness: 'Runs practice websites that are weak on purpose, such as DVWA and Mutillidae.' },
  { port: 445, name: 'netbios-ssn', version: 'Samba smbd 3.0.20-Debian', banner: 'Samba 3.0.20-Debian · workgroup: WORKGROUP', critical: true,
    weakness: 'With the "username map script" setting, this version runs text from the login name as a command (CVE-2007-2447).',
    fixes: [
      { text: 'Update Samba and remove the "username map script" setting', right: true, result: 'Samba updated and the dangerous setting removed.' },
      { text: 'Give every user a longer password', result: 'The weakness works before any password is checked.' },
      { text: 'Rename the workgroup', result: 'A name changes nothing about the weakness.' },
    ] },
  { port: 1524, name: 'bindshell', version: 'Metasploitable root shell', banner: 'root@metasploitable:/#', critical: true,
    weakness: 'Somebody left a door open: whoever connects is root at once, without a password.',
    fixes: [
      { text: 'Add a warning text to the shell', result: 'An attacker reads the warning and carries on as root.' },
      { text: 'Block it only at night', result: 'Then it is open all day.' },
      { text: 'Remove the entry from inetd.conf, then look for how it got there', right: true, result: 'The listener is gone, and an investigation has been opened.' },
    ] },
  { port: 3306, name: 'mysql', version: 'MySQL 5.0.51a-3ubuntu5', banner: '5.0.51a-3ubuntu5', weakness: 'The database user root has no password.' },
  { port: 3632, name: 'distccd', version: 'distccd v1 (GNU) 4.2.4', banner: 'distccd v1 ((GNU) 4.2.4)', critical: true,
    weakness: 'A helper for building programs. It runs commands for everybody who asks (CVE-2004-2687).',
    fixes: [
      { text: 'Stop it, or allow only the build machines that need it', right: true, result: 'distccd stopped. Nobody on this server needed it.' },
      { text: 'Restart it every hour', result: 'It is just as open after every restart.' },
      { text: 'Give it more memory', result: 'That makes it faster, also for an attacker.' },
    ] },
  { port: 5432, name: 'postgresql', version: 'PostgreSQL DB 8.3.0 - 8.3.7', banner: 'PostgreSQL 8.3.1 · authentication: md5', weakness: 'The user postgres has the password postgres.' },
  { port: 5900, name: 'vnc', version: 'VNC (protocol 3.3)', banner: 'RFB 003.003', weakness: 'Remote desktop with a password that is in every word list.' },
  { port: 6667, name: 'irc', version: 'UnrealIRCd', banner: ':irc.Metasploitable.LAN NOTICE AUTH :*** Looking up your hostname...', critical: true,
    weakness: 'Another download that was replaced by one with a backdoor. Nobody noticed for months (CVE-2010-2075).',
    fixes: [
      { text: 'Change the name of the chat server', result: 'The backdoor does not care about the name.' },
      { text: 'Remove it, or install a clean version after checking its checksum', right: true, result: 'The infected package was removed.' },
      { text: 'Allow fewer users at once', result: 'An attacker needs only one connection.' },
    ] },
  { port: 8180, name: 'http', version: 'Apache Tomcat/Coyote JSP engine 1.1', banner: 'HTTP/1.1 200 OK · Server: Apache-Coyote/1.1', weakness: 'The admin page accepts the user name and password that everybody knows from the manual.' },
]

export const criticalPorts = targetServices.filter(service => service.critical).map(service => service.port)
export const findService = (port: number) => targetServices.find(service => service.port === port)

/** Names of the modules in the real framework. What they print here is a fixed text. */
export const targetModules = [
  { name: 'exploit/unix/ftp/vsftpd_234_backdoor', date: '2011-07-03', rank: 'excellent', port: 21, title: 'VSFTPD v2.3.4 Backdoor Command Execution' },
  { name: 'exploit/multi/samba/usermap_script', date: '2007-05-14', rank: 'excellent', port: 445, title: 'Samba "username map script" Command Execution' },
  { name: 'exploit/unix/irc/unreal_ircd_3281_backdoor', date: '2010-06-12', rank: 'excellent', port: 6667, title: 'UnrealIRCD Backdoor Command Execution' },
]
