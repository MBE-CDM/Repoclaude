package ma.eqdom.middleware.fimp01.supervision;

/** Erreur technique arrêtant le traitement (les anomalies de ligne E003/E004 ne sont jamais des exceptions). */
public class Fimp01Exception extends RuntimeException {
    private final CodeErreur code;
    private final String detail;

    public Fimp01Exception(CodeErreur code, String message) { this(code, message, null); }

    public Fimp01Exception(CodeErreur code, String message, Throwable cause) {
        super(code.complet() + " – " + message, cause);
        this.code = code;
        this.detail = message;
    }

    public CodeErreur code() { return code; }

    /** Message sans le préfixe du code (le code est porté à part dans les résultats et les alertes). */
    public String detail() { return detail; }
}
