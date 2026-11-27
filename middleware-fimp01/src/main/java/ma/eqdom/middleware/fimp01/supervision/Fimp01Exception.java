package ma.eqdom.middleware.fimp01.supervision;

/** Erreur technique arrêtant le traitement (les anomalies de ligne E003/E004 ne sont jamais des exceptions). */
public class Fimp01Exception extends RuntimeException {
    private final CodeErreur code;

    public Fimp01Exception(CodeErreur code, String message) { this(code, message, null); }

    public Fimp01Exception(CodeErreur code, String message, Throwable cause) {
        super(code.complet() + " – " + message, cause);
        this.code = code;
    }

    public CodeErreur code() { return code; }
}
