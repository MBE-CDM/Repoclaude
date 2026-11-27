package ma.eqdom.middleware.console;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Redirige la racine vers la console. */
@Controller
@ConditionalOnWebApplication
public class ConsoleAccueil {
    @GetMapping({"/", "/console", "/console/"})
    public String accueil() { return "redirect:/console/index.html"; }
}
