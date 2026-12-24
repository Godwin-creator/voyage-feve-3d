# Le voyage d'une fève

Un récit 3D au défilement qui suit une fève de cacao de sa cabosse, près de Kpalimé, jusqu'au port d'Anvers. Il présente l'idée de ChainCacao : une traçabilité café-cacao sur blockchain pour répondre au règlement européen contre la déforestation (EUDR).

**Site en ligne :** https://godwin-creator.github.io/voyage-feve-3d/

## Comment l'utiliser

- **Sur PC :** fais défiler à la molette (défilement adouci). Glisse la souris sur la cabosse ou le globe pour les tourner. Survole un bloc du registre pour lire son contenu. Touches 1 à 6, ou J et K, pour passer d'un chapitre à l'autre.
- **Sur téléphone :** les textes passent en colonne sous la scène. Glisse le doigt de côté pour tourner les objets, touche un bloc pour le lire. La qualité est réduite (pas d'ombres ni de halo) pour rester fluide.

Les cinq chapitres : récolte, fermentation, séchage, registre en blocs, export vers l'Europe. Les données de lot affichées sont des exemples.

## Techniques

- **Shaders injectés dans les matériaux PBR de Three.js (`onBeforeCompile`) :** peau de la cabosse avec côtes et taches, fèves qui sèchent du blanc au violet puis au brun, claie tressée, écorce, feuilles avec nervures qui bougent au vent.
- **Globe avec images NASA :** jour, lumières des villes côté nuit, océans brillants, relief en bosses, atmosphère, trajet lumineux de Lomé à Anvers.
- **Mise en scène au défilement :** caméra, couleurs et lumières interpolées entre chapitres, cabosse qui s'ouvre, 720 fèves animées une par une (InstancedMesh).
- **Registre en blocs :** shader holographique, liens animés, survol avec raycasting et info-bulle.
- **Post-traitement :** halo lumineux (UnrealBloom), ombres douces, aberration chromatique liée à la vitesse de défilement, grain, vignettage.
- **Version PC et version téléphone :** curseur personnalisé, parallaxe à la souris, clavier sur PC ; gestes, mise en page en colonne et qualité réduite sur téléphone ; baisse de qualité automatique si les images par seconde chutent.
- **Accessibilité :** vrais titres HTML, `prefers-reduced-motion` respecté, écran de chargement avec progression réelle, message si WebGL est absent.

Pile : HTML, CSS et JavaScript en modules ES sans étape de build. [Three.js](https://threejs.org) 0.170, [GSAP](https://gsap.com) 3.12 avec ScrollTrigger, [Lenis](https://lenis.darkroom.engineering) 1.1, chargés depuis jsDelivr.

## Lancer en local

Les modules ES ne se chargent pas depuis `file://`, il faut un petit serveur :

```bash
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```

## Vérification et mise en ligne automatiques

GitHub Pages publie le site depuis la branche `main`. GitHub Actions s'occupe des contrôles :

1. à chaque envoi, il vérifie le HTML, les fichiers référencés et la syntaxe JavaScript (`scripts/check.mjs`) ;
2. il ouvre la page dans Chrome sans écran et échoue si elle affiche une erreur ou ne démarre pas (`scripts/smoke.mjs`) ;
3. après chaque publication de Pages, il ouvre le site en ligne et refait le même contrôle.

## Crédits des ressources

| Fichier | Source | Licence |
| --- | --- | --- |
| `assets/earth-day.webp` | NASA Visible Earth, Blue Marble, via le paquet npm three-globe | Domaine public |
| `assets/earth-night.webp` | NASA Visible Earth, Black Marble, via le paquet npm three-globe | Domaine public |
| `assets/earth-relief.webp` | Relief terrestre NASA, via le paquet npm three-globe | Domaine public |
| `assets/earth-rough.webp` | Dérivé du masque des océans NASA, via le paquet npm three-globe | Domaine public |
| `assets/env-sunset.jpg` | Panorama « Venice Sunset », Poly Haven, converti en JPG | CC0 |

Cabosse, fèves, feuilles, claie et blocs sont modélisés en code. Polices Fraunces et Manrope, Google Fonts (SIL Open Font License).

Démo conçue avec Claude pour Komi Godwin EDOH BEDI, décembre 2026.

## Licence

Code sous licence MIT, voir [LICENSE](LICENSE). Les images gardent leur propre licence (tableau ci-dessus).
