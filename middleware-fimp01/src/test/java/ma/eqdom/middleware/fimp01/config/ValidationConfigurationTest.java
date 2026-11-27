package ma.eqdom.middleware.fimp01.config;

import ma.eqdom.middleware.fimp01.Donnees;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Le job refuse de démarrer sur une configuration incomplète (contrôles de démarrage). */
class ValidationConfigurationTest {
    private static Fimp01Properties avec(Fimp01Properties.Pattern p, Fimp01Properties.Fichier f, Fimp01Properties.BatchCsv b, Fimp01Properties.Rest r) {
        var d = Donnees.props(Path.of("target"));
        return new Fimp01Properties(p, null, d.extraction(), d.infocentre(), f, null, null, b, null, r, d.repertoireTravail(), null, null);
    }

    @Test void configurationsInvalides() {
        assertThatThrownBy(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.BATCH_CSV, null, null, null))).hasMessageContaining("fimp01.batch-csv");
        var sftpSansHote = new Fimp01Properties.BatchCsv(Fimp01Properties.BatchCsv.Transport.SFTP, null, null, null);
        assertThatThrownBy(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.BATCH_CSV, null, sftpSansHote, null))).hasMessageContaining("sftp.host");
        var cftIncomplet = new Fimp01Properties.BatchCsv(Fimp01Properties.BatchCsv.Transport.CFT, null, new Fimp01Properties.Cft(null, null, null, null, null, null, null), null);
        assertThatThrownBy(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.BATCH_CSV, null, cftIncomplet, null))).hasMessageContaining("part et idf");
        assertThatThrownBy(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.REST_JSON, null, null, null))).hasMessageContaining("url-base");
        var sep = new Fimp01Properties.Fichier(";;", null, null, null);
        assertThatThrownBy(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.REST_JSON, sep, null, null))).hasMessageContaining("separateur");
        var col28SansNom = new Fimp01Properties.Fichier(null, null, null, new Fimp01Properties.ColonneSupplementaire(" ", "0.00"));
        assertThatThrownBy(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.REST_JSON, col28SansNom, null, null))).hasMessageContaining("PO-01");
    }

    @Test void configurationValide() {
        var rest = new Fimp01Properties.Rest("https://hub", null, null, null, null, null);
        assertThatCode(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.REST_JSON, null, null, rest))).doesNotThrowAnyException();
        var cft = new Fimp01Properties.BatchCsv(Fimp01Properties.BatchCsv.Transport.CFT, null, new Fimp01Properties.Cft(null, List.of("SEND"), "HUB", "FIMP01", null, null, null), null);
        assertThatCode(() -> Fimp01Config.valider(avec(Fimp01Properties.Pattern.BATCH_CSV, null, cft, null))).doesNotThrowAnyException();
    }
}
