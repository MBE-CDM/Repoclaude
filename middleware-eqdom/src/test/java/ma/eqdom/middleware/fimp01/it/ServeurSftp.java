package ma.eqdom.middleware.fimp01.it;

import org.apache.sshd.common.file.virtualfs.VirtualFileSystemFactory;
import org.apache.sshd.server.SshServer;
import org.apache.sshd.server.keyprovider.SimpleGeneratorHostKeyProvider;
import org.apache.sshd.server.session.ServerSession;
import org.apache.sshd.sftp.server.FileHandle;
import org.apache.sshd.sftp.server.SftpEventListener;
import org.apache.sshd.sftp.server.SftpSubsystemFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Serveur SFTP embarqué (Apache MINA SSHD) jouant le SFTP du Hub ; trace les noms des fichiers écrits. */
public class ServeurSftp {
    public static final String USER = "middleware", PASSWORD = "Sftp_pass1";
    public final Path racine;
    public final Set<String> fichiersEcrits = ConcurrentHashMap.newKeySet();
    private SshServer sshd;
    private int port;

    public ServeurSftp() throws IOException {
        racine = Files.createTempDirectory("hub-sftp");
        Files.createDirectories(racine.resolve("in/impayes"));
        Files.createDirectories(racine.resolve("out/impayes"));
    }

    public synchronized ServeurSftp demarrer() throws IOException {
        sshd = SshServer.setUpDefaultServer();
        sshd.setPort(port);
        sshd.setKeyPairProvider(new SimpleGeneratorHostKeyProvider(racine.resolveSibling(racine.getFileName() + "-hostkey.ser")));
        sshd.setPasswordAuthenticator((u, p, s) -> USER.equals(u) && PASSWORD.equals(p));
        SftpSubsystemFactory f = new SftpSubsystemFactory.Builder().build();
        f.addSftpEventListener(new SftpEventListener() {
            @Override
            public void writing(ServerSession session, String remoteHandle, FileHandle localHandle, long offset, byte[] data, int dataOffset, int dataLen) {
                fichiersEcrits.add(localHandle.getFile().getFileName().toString());
            }
        });
        sshd.setSubsystemFactories(List.of(f));
        sshd.setFileSystemFactory(new VirtualFileSystemFactory(racine));
        sshd.start();
        port = sshd.getPort();
        return this;
    }

    public synchronized void arreter() throws IOException { if (sshd != null) sshd.stop(true); sshd = null; }

    public int port() { return port; }

    public Path depot() { return racine.resolve("in/impayes"); }
    public Path retours() { return racine.resolve("out/impayes"); }
}
