#!/usr/bin/env bash
# Deletes the 170 SAFE_MERGED branches from the 2026-12-27 audit (main was 8897516).
# NOT RUN. Read summary.md first. Needs `gh` logged in with push access.
#
# Each line first checks the branch still has the audited tip and has no open PR
# as head or base; if either check fails, that branch is skipped.
#
# RECOVERY: restore any branch with
#   gh api -X POST repos/justlooking30/cart-chaos-golf/git/refs -f ref=refs/heads/<name> -f sha=<sha>
# Tip of every branch this script can delete (<sha> <name>):
#   e2372dd93cff47e4359c2a77a1211eeb8ed41213 claude/about-credits
#   967efaa4ed865d862a89a774b18abec41dda8602 claude/adult-menu
#   4a0e11938d2feb7496b0de1118e9f86d0de6eaf4 claude/advice-label-short-landscape
#   e6c65e641cfa1397c428b4ffbeeb576c6ebc2637 claude/aim-line
#   2ee849f0c0a9954e446f0cce1a8e626038da2252 claude/audio-resume
#   50c399c52602ad72cf2ceb7efc5269ae97b37d6c claude/backspin-179
#   415c52ed83e382dc30f6f9d0a9b14f81ba9ae06e claude/beta-fixes-1
#   42c5e3fc8107c1b40241dd82bcf01c3244292ed2 claude/bundle-local
#   2bc580666bc574448358027a4246d03fb5669671 claude/caddy-mode
#   a05c0b7e1061d541a18ef6adfb54e1025be2f4b2 claude/california-sky
#   60973a9518cccb582221d80462fa13072b63601d claude/cameras
#   8bdeacd0d515840377fb24d801a32f22579f960d claude/cart-flight
#   c8932fd21d15c4fd20a268d02d17bf26d8de85b1 claude/cart-race-mode
#   2098a3d34a022483a5bbf58a1785b8ddb9595990 claude/cart-shadow-smooth
#   6d4112980ec428ef9fa5decc999fc512aace7445 claude/ci-optional
#   2521c071c0de587f08e08def81ad33b72eecdf42 claude/cigar-fix
#   075986c05784bf01de35a78a61b77dacc1067197 claude/cliffside-hideouts
#   e9b73558b74378543c6ac28f00882ed2aed7f169 claude/cliffside-nine
#   1ecbb1087effa936f79d95e8675176ecc7bffcaf claude/club-bag-107
#   cf9b0324bd3b76e2a419004ac410749a1b0417a5 claude/club-distances
#   f0044d1708b2b8b52d269330126173e8181637dd claude/clubhouse-183
#   bda68b77fe8f28ad85909a839cc6a8e5a8179174 claude/clubhouse-bar-walk
#   c274045fecce26d71f07f68b6765e51a54b4d865 claude/clubhouse-interior
#   89bce4c15516d67148c67295a49be004e48711d7 claude/coastal-courses
#   b4342bf6740b2e7a7b5d701ce87c7d034b65d98e claude/daily-best-198
#   5b5df05118500035a65ddb384f00196af8d2c9e9 claude/daily-challenge
#   6f7b3387abb951f2b63ddd451ffa8d89d00480de claude/daisy-cart-closer
#   60d407409da14ece2ff21187bba3f94fd452b456 claude/daisy-entrance
#   dd2208dfad60fe94fd8b4821b403cfebff6ee6eb claude/daisy-family
#   2ff7743739e3412429414f09ca8238a32cbd7fff claude/daisy-kokoro-voices
#   032d5b1fe036b78ddd8005db49c780305136630e claude/daisy-proportions
#   7e15216e5e1d7c75f707a80f2958d1cc3ce404bb claude/daisy-serve
#   2bdb0f0367aa7504acbc963c83af653edcef57b9 claude/damage-hud
#   25a45139cd6f3b696c5a11be7162bc611c2d8a56 claude/damage-hud-114
#   c9d209396993fa5b6f2320eca1d19148c3b12177 claude/damage-mode
#   7856fbd5efbb19a6218bded0ab72e7d45c13c81c claude/drink-btn-320
#   e27b7dcb74985c8f26c276fc8abceffb61e8da3b claude/drinks-cart
#   2b949922f71921dfe8595db9f44dd383d56218fb claude/drive-challenges
#   e2bee356a2cf888e512cfc06014ea2c306047660 claude/driving-range
#   d652b66b888d8c5ae54dcc68f91e2d9d4092bba2 claude/easier-fishing
#   fc66426186a5cd7a87589d1babe603f00fd12ebf claude/eject-crawl
#   761ffc76651328aba4a43e208e542ec2820ffc61 claude/entrance-polish
#   b99401af41b17c362dd4eba1d6f611b63960cfde claude/esc-menu
#   9071b2feecbe3e4da54e24051775f4bf6eec5c84 claude/family-mode
#   d6ca075f07b7ea6d28279d95a5b0c589776b58da claude/family-virgin
#   06ab58f6c287a21f56ecb3b573b8f178292c2935 claude/first-swing-178
#   1114ab07e3411d498803db4bd8037042d73dab6f claude/fix-bag-meter-landscape
#   b0a80fe9c21c5675f48894e2fe84ea92f8387da9 claude/fix-drinks-landscape
#   2336a6107c060422505689d7bf3e14bcf6952503 claude/fix-family-outfit-check
#   a840f4039e49ad4b13a137c13c82999a2bf2a8cf claude/fix-flight-hint-test
#   c283364b73baab17ad788ee8117c8cc735811cb4 claude/fix-online-reload
#   de6fe00c9fe98bb721f1fa3c5bee1f4945971b49 claude/fix-online-resync-flake
#   e77c59636d8d858ec437b85f6f91810c877e7265 claude/fix-online-spinreach
#   58a9ef2cf545dc6174408ec125b4937e58dca6b5 claude/fix-race-respawn-skip
#   44b3c1d82a3ea32c45f95aacbf37fa539f03807a claude/fix-s9-landscape
#   e8abbcd08a1a649abbf50d118b0625f2889c51f3 claude/fix-secret-island
#   3a4b0657cac1a0e1a80d2a8da0bc856fdae283a7 claude/fix-tablet-help-timeout
#   c3a4b06102f99b72c2fd6940a95a41dac0c633db claude/fix-tablet-joystick
#   61eb3f0da92d8867f1f9c597a7339d3fa7fdd28d claude/fix-tests-one-course
#   f554ca28d5600534ceb27a38ba1139ad126e6eaf claude/fix-total-hud
#   f8d37a8e3d26f1238a97f2ed1c4416f1b6273fa4 claude/fix-volcano-hud
#   9e0b9c48ff5f2b666382e6172ce0b5751f57022d claude/flag-78
#   8017567b3ab86f2d2e46149e43ec3ff08990337a claude/flag-proportion-181
#   465d7aa7435545a34ccbe049983f30cad87b4d66 claude/flaky-dive-69
#   41cba491c53b7a9c2adfd922fd829a4525a9b7f7 claude/flatter-fairways
#   6252549ec8c623d61b0735072b5d82955ca02ca8 claude/flight-pitch-water
#   334f7c67a483c0c6aa2a393662bb701d85162023 claude/fog-horizon
#   f1c7375863e05ad8df41f2408ca4211cf0387504 claude/free-food-drink
#   afab4494a5f21230c6826b8962657d1f841473be claude/gallant-wright-ckuwtl
#   8c83473418b3d1a050d8b3a917a6394f61a8cc76 claude/gardens-tuning
#   2718196334439483ec81070daca9f83e7d79a2aa claude/golf-progression
#   62fdda091b722ba91e63ebee4781b0a3f1a9fe7a claude/grand-clubhouse
#   5125c8ef3b8537a7a8e96e0222a592ed78c14426 claude/guided-first-hole
#   0784a32328d62deccdee01fc8b5ee5cb8320d6f0 claude/hand-grip
#   b17f0752fbcc5ea9e0e04e44bb133b8ebbd75c0c claude/high-speed-eject
#   90d8c7a5791f90d19f5ac2436ec1376c6760ab4e claude/hole-path-races
#   e34c6404d9fa75caed6f1183cf52c63b95cea3f2 claude/horizon-haze
#   6514bcd7df34c681b6a1a2024d906750e7fd7342 claude/hud-cleanup
#   263c55a26273548202fd0d7a41abd5bd51ed3b1c claude/hud-fixes-81
#   77a878d57a5afe0a1f6d3b95a92e9d8d5c6c523c claude/island-flyhome-fallback
#   61348032976fbf5a3e5e170f1a3011b8a65c17c3 claude/island-hud-overlap
#   f5a4471ee3c8ab67d461a9c14688543b5508513a claude/island-hud-phone
#   cf953fe7d79c198c9be39d6b9aca70c4bf223f60 claude/island-intro
#   fe62945016fb58d9c3cc4983f5623499364795fb claude/island-look
#   0ae4c3272b5c36f385f919f98954886e0a6d2975 claude/island-palms
#   c2c70f579a0bbd7ab04c09b74c7e1478706eb77e claude/island-paul-framing
#   d77a8bc4f38d95988df72f6b06f63daf6d657fbe claude/island-welcome
#   35d3a3bf9b3da9b9f5d31bd30cf44b757ee0a418 claude/lb-name-field
#   923db5c464640c31de8272014af71179457562ea claude/lb-profanity
#   2e2a36adbb46f9b8134ac10910ab4a9aec46cbb7 claude/lb-profanity-2
#   7552cf39aaf23d1f9749f1008b4323a1c6d2b0f9 claude/lb-profanity-3
#   180313240b2b7c444edc7f0a360cacbe51c09455 claude/leap-142
#   01b8d5297e67dd7ad02a84d3b4d12b4aef3ebe39 claude/leap-hunt
#   f52b1fb865249f36fb29bd8e10755a7f0cfa782c claude/limitless-world
#   4d4230dc23b401d2c408d6f014ad2afb2819475e claude/matchplay
#   14c97b1da16ecfdb8e4564c8bb0e60d4bfbec9b0 claude/message-queue
#   46b31ad88a99acb9ac23fb217ed78024d0a60084 claude/meter-landscape-xl
#   fafb4c38ee012e45685c3eefeca83c9140a17474 claude/mobile-controls
#   06e0306d669ba4a87607bfe3c96af2068a29900a claude/mobile-hud-compact
#   fa36df17ea2243cdb3c66bab9f8a92f7b522a4b6 claude/motion-lowest
#   d623adb20a5813d657ad0aebdcfebcbfbc5f03bf claude/no-opt-paths
#   cad29629a087d052f6477727987eb39896025e9c claude/ocean-76
#   92bed60d9e9c7c0d4e42ba792c737766e15ba7e8 claude/ocean-hole
#   a1a032216512cdf07e5b7dd79185c5d0b1b5aff9 claude/one-course-18
#   da831cb7522ef52c9d8fc9dfe0d29c254ab67c09 claude/online-1v1
#   a0620f58e072f17532b1808dbf8901258e6c72af claude/online-landscape
#   855a2e3368f58459419896aa0945af321ee749c7 claude/online-reload-196
#   a3104cb640520666c11d24c5dd1cdfff144b8b7b claude/parkland-nine
#   e7dbc1b69cd46d9ffe75e46113f016b8dbab243c claude/parkland-nine-followup
#   411c928a69d76bc2e686a79a57286cff3c3abdaf claude/paul-british-voice
#   3466814802cccd6aa6885116998b02f890758860 claude/paul-cap
#   52815edd084d5ef9af820a81b8fffe07d4139d24 claude/paul-runover
#   f740f03fd8db49af9b5e2a1b567f2b673b9fdb08 claude/paul-swing
#   9e7fc87cbb86946310bf1b66f4a48fe1f3cbe771 claude/perf
#   62c77203a1481f80b33f616d0feb349634c214f6 claude/polish-54
#   27f4fb5a320c9f38e84b623ab69e4aa3dfde178d claude/popstar
#   162c7518881dba3bb65cd5fa383ec2902ab5afff claude/port-helpup-paul
#   4fb37fc1472c0151dce75d7e37313f9d70bb40b2 claude/privacy-keys
#   b4c6bbb9b2dd1a9e7718effd652872869dbeb813 claude/privacy-swing-keys
#   6525ece31f9c40b99d39302ba5e5fb04b57044f3 claude/putting-gardens-v2
#   e3418837e9bddbf41d6508cd01e0e17a45ba3933 claude/putting-relief-markers
#   b4b2e01db952f6c17a88b3fabcbb68fae53c0bea claude/quick-round
#   afd691100b3764497c695fdad32b25bb403c8351 claude/race-clubhouse
#   d8c719d21b086fa88b3a94a87b1e65b5cdeebb68 claude/race-clubhouse-portrait
#   fe79184d531e56f947dd3024bb5d97175e6eb42e claude/race-clubhouse-view
#   26e1cb11600d7104f2ae7e22f238bbefabcc8b27 claude/race-green-gates-only
#   8b4958ed01fd3aa2431970efbee0d26d4a296221 claude/race-tip-hotspot
#   9d92f9dd5ac3c2e39077d83ec05f53b46dfdc963 claude/range-hud-compact
#   95d1f0c93808dff539aa2f8870d1f8d2dffa7bfa claude/readability
#   f5e6a541332d7af1c8d0e81d317a412441417074 claude/redteam
#   70eb2ad6e3625e44b5aa2a975950941a249adef7 claude/redteam-followups
#   04dc05cfd7c38ad49fa81059b23905ebdf0bd34d claude/remove-clubhouse-interior
#   e325c473aeb7c2258fe584d12ee53947edeb29d6 claude/resume-flight-wait
#   7e0047f5460f429de6cdd585685e114e22d32275 claude/resume-round-48
#   7beb6bd0edfa39d0991732f79b69ac9f752ae6b1 claude/resume-wrapup-retry
#   2768061b13a636475193c8fa7f05320328833668 claude/resync-check-gaps
#   8f7065058ed84f753fc17abe6bee4968b276dd03 claude/ride-with-daisy
#   f107115f5642cdf92bf8025c8ec37297e481e18a claude/rr-matchplay-fix-2
#   4224e2292edcac81d172e92a83dbb12b1ce40caf claude/runover-polish
#   8706849613b50ddcc84fe0589e106f91fc52ba88 claude/secret-island
#   6bc401125ce64c7ff85d00b50a2dac8d234c8e31 claude/security-audit
#   2026571761850ac20b22ceb7d2588aa66e1ef290 claude/serve-scale
#   63223a27878ca19b00fc239eaa2f4fa94899cf25 claude/shot-feedback
#   c39b6ef4bb77387e4993e40594cea249a166354d claude/softer-flight
#   675cd39d5df6bc26bfd891990fb71b4a78901fd7 claude/solid-structures
#   6fef43d9e201ecd560fa8f265ccf7f2b5beb0cf5 claude/sound-pass
#   273dd966d0907987890d77176e79c3d4d5a53c97 claude/static-grass
#   77bf1940a57e3e7f7ee1d9bc0d52bd182df11aef claude/swing-feedback-aids
#   5e5f296285738d83f017fdd4ebd2c448bec56acb claude/taller-trees-v2
#   864108121f9f19a7f03578fee75365786e6ab4f0 claude/tap-steal-wording
#   b9d9d25face37eb95f8e6649dcab000c44382911 claude/test-flakes
#   3879dccb6097200c7528201174f4971337ee2d08 claude/test-load-timeouts
#   c582df1c8ba49ecc9934b3535154a58489eef6b9 claude/test-tidyups
#   3306b36cebad32a9d5d0cb9273b74ce57253bdc3 claude/tests-reliable-53
#   9e8b6c53c8fb8b3a5d0e351c420dad7483874b2b claude/tests-update
#   fcef328ad154aaf043d0f6bcafd92ac311f07cb9 claude/title-redesign
#   5ee32fce9306a208347dbe21715ae7290135a9e1 claude/title-settings-177
#   877b365f29b8c1e28873a4837c6b8edd1ffa6bc5 claude/tree-gap-fix
#   29c6ef41ca1024839dfc2530293b46fce4709cb4 claude/tt-name-prompt
#   2644d05c8a0be09b11ef65fa1d65cb404b5a52bf claude/ui-polish-50
#   3ff725ca462ad834f735e6547901dfac9ea0e00b claude/ux-drive-hud
#   843dd11e33a3c8a2633069f54a0244110e868e13 claude/ux-fast-start
#   ca0ac77d0579959f3a9452ff2eeaaeee81bc274a claude/ux-golf-controls
#   fa75a215f14ed28a45610c31d691f19cc938b296 claude/ux-settings-a11y
#   9b0fbae9026d20bc5c4910b315831e615b5575ba claude/voice-refresh
#   2986abb6f9cc7e03be5b986d825e87a7d6033e84 claude/voice-static
#   adaefc972b3d776c22252eb676969e64d053da66 claude/volcano-calm
#   e6a6bc67801b8b433776229b719cb231f604b86e claude/volcano-gardens
#   a37a5fefd1eb8a0435cd54efdb18409a19b21b7c claude/volcano-putting
#   7f291936a9ff0868b52bd9d0eb600833969b242c claude/wind-putt-break

set -u
R=repos/justlooking30/cart-chaos-golf

check() { # name sha
  local tip head base
  tip=$(gh api "$R/git/ref/heads/$1" --jq .object.sha) || { echo "  SKIP: cannot read branch"; return 1; }
  [ "$tip" = "$2" ] || { echo "  SKIP: tip moved to $tip"; return 1; }
  head=$(gh api "$R/pulls?state=open&head=justlooking30:$1" --jq length) || return 1
  base=$(gh api "$R/pulls?state=open&base=$1" --jq length) || return 1
  [ "$head" = 0 ] && [ "$base" = 0 ] || { echo "  SKIP: open PR"; return 1; }
}

echo "claude/about-credits"; check "claude/about-credits" e2372dd93cff47e4359c2a77a1211eeb8ed41213 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/about-credits
echo "claude/adult-menu"; check "claude/adult-menu" 967efaa4ed865d862a89a774b18abec41dda8602 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/adult-menu
echo "claude/advice-label-short-landscape"; check "claude/advice-label-short-landscape" 4a0e11938d2feb7496b0de1118e9f86d0de6eaf4 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/advice-label-short-landscape
echo "claude/aim-line"; check "claude/aim-line" e6c65e641cfa1397c428b4ffbeeb576c6ebc2637 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/aim-line
echo "claude/audio-resume"; check "claude/audio-resume" 2ee849f0c0a9954e446f0cce1a8e626038da2252 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/audio-resume
echo "claude/backspin-179"; check "claude/backspin-179" 50c399c52602ad72cf2ceb7efc5269ae97b37d6c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/backspin-179
echo "claude/beta-fixes-1"; check "claude/beta-fixes-1" 415c52ed83e382dc30f6f9d0a9b14f81ba9ae06e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/beta-fixes-1
echo "claude/bundle-local"; check "claude/bundle-local" 42c5e3fc8107c1b40241dd82bcf01c3244292ed2 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/bundle-local
echo "claude/caddy-mode"; check "claude/caddy-mode" 2bc580666bc574448358027a4246d03fb5669671 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/caddy-mode
echo "claude/california-sky"; check "claude/california-sky" a05c0b7e1061d541a18ef6adfb54e1025be2f4b2 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/california-sky
echo "claude/cameras"; check "claude/cameras" 60973a9518cccb582221d80462fa13072b63601d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cameras
echo "claude/cart-flight"; check "claude/cart-flight" 8bdeacd0d515840377fb24d801a32f22579f960d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cart-flight
echo "claude/cart-race-mode"; check "claude/cart-race-mode" c8932fd21d15c4fd20a268d02d17bf26d8de85b1 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cart-race-mode
echo "claude/cart-shadow-smooth"; check "claude/cart-shadow-smooth" 2098a3d34a022483a5bbf58a1785b8ddb9595990 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cart-shadow-smooth
echo "claude/ci-optional"; check "claude/ci-optional" 6d4112980ec428ef9fa5decc999fc512aace7445 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ci-optional
echo "claude/cigar-fix"; check "claude/cigar-fix" 2521c071c0de587f08e08def81ad33b72eecdf42 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cigar-fix
echo "claude/cliffside-hideouts"; check "claude/cliffside-hideouts" 075986c05784bf01de35a78a61b77dacc1067197 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cliffside-hideouts
echo "claude/cliffside-nine"; check "claude/cliffside-nine" e9b73558b74378543c6ac28f00882ed2aed7f169 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/cliffside-nine
echo "claude/club-bag-107"; check "claude/club-bag-107" 1ecbb1087effa936f79d95e8675176ecc7bffcaf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/club-bag-107
echo "claude/club-distances"; check "claude/club-distances" cf9b0324bd3b76e2a419004ac410749a1b0417a5 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/club-distances
echo "claude/clubhouse-183"; check "claude/clubhouse-183" f0044d1708b2b8b52d269330126173e8181637dd && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/clubhouse-183
echo "claude/clubhouse-bar-walk"; check "claude/clubhouse-bar-walk" bda68b77fe8f28ad85909a839cc6a8e5a8179174 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/clubhouse-bar-walk
echo "claude/clubhouse-interior"; check "claude/clubhouse-interior" c274045fecce26d71f07f68b6765e51a54b4d865 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/clubhouse-interior
echo "claude/coastal-courses"; check "claude/coastal-courses" 89bce4c15516d67148c67295a49be004e48711d7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/coastal-courses
echo "claude/daily-best-198"; check "claude/daily-best-198" b4342bf6740b2e7a7b5d701ce87c7d034b65d98e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daily-best-198
echo "claude/daily-challenge"; check "claude/daily-challenge" 5b5df05118500035a65ddb384f00196af8d2c9e9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daily-challenge
echo "claude/daisy-cart-closer"; check "claude/daisy-cart-closer" 6f7b3387abb951f2b63ddd451ffa8d89d00480de && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daisy-cart-closer
echo "claude/daisy-entrance"; check "claude/daisy-entrance" 60d407409da14ece2ff21187bba3f94fd452b456 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daisy-entrance
echo "claude/daisy-family"; check "claude/daisy-family" dd2208dfad60fe94fd8b4821b403cfebff6ee6eb && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daisy-family
echo "claude/daisy-kokoro-voices"; check "claude/daisy-kokoro-voices" 2ff7743739e3412429414f09ca8238a32cbd7fff && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daisy-kokoro-voices
echo "claude/daisy-proportions"; check "claude/daisy-proportions" 032d5b1fe036b78ddd8005db49c780305136630e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daisy-proportions
echo "claude/daisy-serve"; check "claude/daisy-serve" 7e15216e5e1d7c75f707a80f2958d1cc3ce404bb && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/daisy-serve
echo "claude/damage-hud"; check "claude/damage-hud" 2bdb0f0367aa7504acbc963c83af653edcef57b9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/damage-hud
echo "claude/damage-hud-114"; check "claude/damage-hud-114" 25a45139cd6f3b696c5a11be7162bc611c2d8a56 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/damage-hud-114
echo "claude/damage-mode"; check "claude/damage-mode" c9d209396993fa5b6f2320eca1d19148c3b12177 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/damage-mode
echo "claude/drink-btn-320"; check "claude/drink-btn-320" 7856fbd5efbb19a6218bded0ab72e7d45c13c81c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/drink-btn-320
echo "claude/drinks-cart"; check "claude/drinks-cart" e27b7dcb74985c8f26c276fc8abceffb61e8da3b && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/drinks-cart
echo "claude/drive-challenges"; check "claude/drive-challenges" 2b949922f71921dfe8595db9f44dd383d56218fb && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/drive-challenges
echo "claude/driving-range"; check "claude/driving-range" e2bee356a2cf888e512cfc06014ea2c306047660 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/driving-range
echo "claude/easier-fishing"; check "claude/easier-fishing" d652b66b888d8c5ae54dcc68f91e2d9d4092bba2 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/easier-fishing
echo "claude/eject-crawl"; check "claude/eject-crawl" fc66426186a5cd7a87589d1babe603f00fd12ebf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/eject-crawl
echo "claude/entrance-polish"; check "claude/entrance-polish" 761ffc76651328aba4a43e208e542ec2820ffc61 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/entrance-polish
echo "claude/esc-menu"; check "claude/esc-menu" b99401af41b17c362dd4eba1d6f611b63960cfde && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/esc-menu
echo "claude/family-mode"; check "claude/family-mode" 9071b2feecbe3e4da54e24051775f4bf6eec5c84 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/family-mode
echo "claude/family-virgin"; check "claude/family-virgin" d6ca075f07b7ea6d28279d95a5b0c589776b58da && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/family-virgin
echo "claude/first-swing-178"; check "claude/first-swing-178" 06ab58f6c287a21f56ecb3b573b8f178292c2935 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/first-swing-178
echo "claude/fix-bag-meter-landscape"; check "claude/fix-bag-meter-landscape" 1114ab07e3411d498803db4bd8037042d73dab6f && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-bag-meter-landscape
echo "claude/fix-drinks-landscape"; check "claude/fix-drinks-landscape" b0a80fe9c21c5675f48894e2fe84ea92f8387da9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-drinks-landscape
echo "claude/fix-family-outfit-check"; check "claude/fix-family-outfit-check" 2336a6107c060422505689d7bf3e14bcf6952503 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-family-outfit-check
echo "claude/fix-flight-hint-test"; check "claude/fix-flight-hint-test" a840f4039e49ad4b13a137c13c82999a2bf2a8cf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-flight-hint-test
echo "claude/fix-online-reload"; check "claude/fix-online-reload" c283364b73baab17ad788ee8117c8cc735811cb4 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-online-reload
echo "claude/fix-online-resync-flake"; check "claude/fix-online-resync-flake" de6fe00c9fe98bb721f1fa3c5bee1f4945971b49 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-online-resync-flake
echo "claude/fix-online-spinreach"; check "claude/fix-online-spinreach" e77c59636d8d858ec437b85f6f91810c877e7265 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-online-spinreach
echo "claude/fix-race-respawn-skip"; check "claude/fix-race-respawn-skip" 58a9ef2cf545dc6174408ec125b4937e58dca6b5 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-race-respawn-skip
echo "claude/fix-s9-landscape"; check "claude/fix-s9-landscape" 44b3c1d82a3ea32c45f95aacbf37fa539f03807a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-s9-landscape
echo "claude/fix-secret-island"; check "claude/fix-secret-island" e8abbcd08a1a649abbf50d118b0625f2889c51f3 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-secret-island
echo "claude/fix-tablet-help-timeout"; check "claude/fix-tablet-help-timeout" 3a4b0657cac1a0e1a80d2a8da0bc856fdae283a7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-tablet-help-timeout
echo "claude/fix-tablet-joystick"; check "claude/fix-tablet-joystick" c3a4b06102f99b72c2fd6940a95a41dac0c633db && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-tablet-joystick
echo "claude/fix-tests-one-course"; check "claude/fix-tests-one-course" 61eb3f0da92d8867f1f9c597a7339d3fa7fdd28d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-tests-one-course
echo "claude/fix-total-hud"; check "claude/fix-total-hud" f554ca28d5600534ceb27a38ba1139ad126e6eaf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-total-hud
echo "claude/fix-volcano-hud"; check "claude/fix-volcano-hud" f8d37a8e3d26f1238a97f2ed1c4416f1b6273fa4 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fix-volcano-hud
echo "claude/flag-78"; check "claude/flag-78" 9e0b9c48ff5f2b666382e6172ce0b5751f57022d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/flag-78
echo "claude/flag-proportion-181"; check "claude/flag-proportion-181" 8017567b3ab86f2d2e46149e43ec3ff08990337a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/flag-proportion-181
echo "claude/flaky-dive-69"; check "claude/flaky-dive-69" 465d7aa7435545a34ccbe049983f30cad87b4d66 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/flaky-dive-69
echo "claude/flatter-fairways"; check "claude/flatter-fairways" 41cba491c53b7a9c2adfd922fd829a4525a9b7f7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/flatter-fairways
echo "claude/flight-pitch-water"; check "claude/flight-pitch-water" 6252549ec8c623d61b0735072b5d82955ca02ca8 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/flight-pitch-water
echo "claude/fog-horizon"; check "claude/fog-horizon" 334f7c67a483c0c6aa2a393662bb701d85162023 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/fog-horizon
echo "claude/free-food-drink"; check "claude/free-food-drink" f1c7375863e05ad8df41f2408ca4211cf0387504 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/free-food-drink
echo "claude/gallant-wright-ckuwtl"; check "claude/gallant-wright-ckuwtl" afab4494a5f21230c6826b8962657d1f841473be && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/gallant-wright-ckuwtl
echo "claude/gardens-tuning"; check "claude/gardens-tuning" 8c83473418b3d1a050d8b3a917a6394f61a8cc76 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/gardens-tuning
echo "claude/golf-progression"; check "claude/golf-progression" 2718196334439483ec81070daca9f83e7d79a2aa && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/golf-progression
echo "claude/grand-clubhouse"; check "claude/grand-clubhouse" 62fdda091b722ba91e63ebee4781b0a3f1a9fe7a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/grand-clubhouse
echo "claude/guided-first-hole"; check "claude/guided-first-hole" 5125c8ef3b8537a7a8e96e0222a592ed78c14426 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/guided-first-hole
echo "claude/hand-grip"; check "claude/hand-grip" 0784a32328d62deccdee01fc8b5ee5cb8320d6f0 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/hand-grip
echo "claude/high-speed-eject"; check "claude/high-speed-eject" b17f0752fbcc5ea9e0e04e44bb133b8ebbd75c0c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/high-speed-eject
echo "claude/hole-path-races"; check "claude/hole-path-races" 90d8c7a5791f90d19f5ac2436ec1376c6760ab4e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/hole-path-races
echo "claude/horizon-haze"; check "claude/horizon-haze" e34c6404d9fa75caed6f1183cf52c63b95cea3f2 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/horizon-haze
echo "claude/hud-cleanup"; check "claude/hud-cleanup" 6514bcd7df34c681b6a1a2024d906750e7fd7342 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/hud-cleanup
echo "claude/hud-fixes-81"; check "claude/hud-fixes-81" 263c55a26273548202fd0d7a41abd5bd51ed3b1c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/hud-fixes-81
echo "claude/island-flyhome-fallback"; check "claude/island-flyhome-fallback" 77a878d57a5afe0a1f6d3b95a92e9d8d5c6c523c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-flyhome-fallback
echo "claude/island-hud-overlap"; check "claude/island-hud-overlap" 61348032976fbf5a3e5e170f1a3011b8a65c17c3 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-hud-overlap
echo "claude/island-hud-phone"; check "claude/island-hud-phone" f5a4471ee3c8ab67d461a9c14688543b5508513a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-hud-phone
echo "claude/island-intro"; check "claude/island-intro" cf953fe7d79c198c9be39d6b9aca70c4bf223f60 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-intro
echo "claude/island-look"; check "claude/island-look" fe62945016fb58d9c3cc4983f5623499364795fb && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-look
echo "claude/island-palms"; check "claude/island-palms" 0ae4c3272b5c36f385f919f98954886e0a6d2975 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-palms
echo "claude/island-paul-framing"; check "claude/island-paul-framing" c2c70f579a0bbd7ab04c09b74c7e1478706eb77e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-paul-framing
echo "claude/island-welcome"; check "claude/island-welcome" d77a8bc4f38d95988df72f6b06f63daf6d657fbe && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/island-welcome
echo "claude/lb-name-field"; check "claude/lb-name-field" 35d3a3bf9b3da9b9f5d31bd30cf44b757ee0a418 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/lb-name-field
echo "claude/lb-profanity"; check "claude/lb-profanity" 923db5c464640c31de8272014af71179457562ea && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/lb-profanity
echo "claude/lb-profanity-2"; check "claude/lb-profanity-2" 2e2a36adbb46f9b8134ac10910ab4a9aec46cbb7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/lb-profanity-2
echo "claude/lb-profanity-3"; check "claude/lb-profanity-3" 7552cf39aaf23d1f9749f1008b4323a1c6d2b0f9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/lb-profanity-3
echo "claude/leap-142"; check "claude/leap-142" 180313240b2b7c444edc7f0a360cacbe51c09455 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/leap-142
echo "claude/leap-hunt"; check "claude/leap-hunt" 01b8d5297e67dd7ad02a84d3b4d12b4aef3ebe39 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/leap-hunt
echo "claude/limitless-world"; check "claude/limitless-world" f52b1fb865249f36fb29bd8e10755a7f0cfa782c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/limitless-world
echo "claude/matchplay"; check "claude/matchplay" 4d4230dc23b401d2c408d6f014ad2afb2819475e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/matchplay
echo "claude/message-queue"; check "claude/message-queue" 14c97b1da16ecfdb8e4564c8bb0e60d4bfbec9b0 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/message-queue
echo "claude/meter-landscape-xl"; check "claude/meter-landscape-xl" 46b31ad88a99acb9ac23fb217ed78024d0a60084 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/meter-landscape-xl
echo "claude/mobile-controls"; check "claude/mobile-controls" fafb4c38ee012e45685c3eefeca83c9140a17474 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/mobile-controls
echo "claude/mobile-hud-compact"; check "claude/mobile-hud-compact" 06e0306d669ba4a87607bfe3c96af2068a29900a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/mobile-hud-compact
echo "claude/motion-lowest"; check "claude/motion-lowest" fa36df17ea2243cdb3c66bab9f8a92f7b522a4b6 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/motion-lowest
echo "claude/no-opt-paths"; check "claude/no-opt-paths" d623adb20a5813d657ad0aebdcfebcbfbc5f03bf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/no-opt-paths
echo "claude/ocean-76"; check "claude/ocean-76" cad29629a087d052f6477727987eb39896025e9c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ocean-76
echo "claude/ocean-hole"; check "claude/ocean-hole" 92bed60d9e9c7c0d4e42ba792c737766e15ba7e8 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ocean-hole
echo "claude/one-course-18"; check "claude/one-course-18" a1a032216512cdf07e5b7dd79185c5d0b1b5aff9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/one-course-18
echo "claude/online-1v1"; check "claude/online-1v1" da831cb7522ef52c9d8fc9dfe0d29c254ab67c09 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/online-1v1
echo "claude/online-landscape"; check "claude/online-landscape" a0620f58e072f17532b1808dbf8901258e6c72af && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/online-landscape
echo "claude/online-reload-196"; check "claude/online-reload-196" 855a2e3368f58459419896aa0945af321ee749c7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/online-reload-196
echo "claude/parkland-nine"; check "claude/parkland-nine" a3104cb640520666c11d24c5dd1cdfff144b8b7b && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/parkland-nine
echo "claude/parkland-nine-followup"; check "claude/parkland-nine-followup" e7dbc1b69cd46d9ffe75e46113f016b8dbab243c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/parkland-nine-followup
echo "claude/paul-british-voice"; check "claude/paul-british-voice" 411c928a69d76bc2e686a79a57286cff3c3abdaf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/paul-british-voice
echo "claude/paul-cap"; check "claude/paul-cap" 3466814802cccd6aa6885116998b02f890758860 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/paul-cap
echo "claude/paul-runover"; check "claude/paul-runover" 52815edd084d5ef9af820a81b8fffe07d4139d24 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/paul-runover
echo "claude/paul-swing"; check "claude/paul-swing" f740f03fd8db49af9b5e2a1b567f2b673b9fdb08 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/paul-swing
echo "claude/perf"; check "claude/perf" 9e7fc87cbb86946310bf1b66f4a48fe1f3cbe771 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/perf
echo "claude/polish-54"; check "claude/polish-54" 62c77203a1481f80b33f616d0feb349634c214f6 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/polish-54
echo "claude/popstar"; check "claude/popstar" 27f4fb5a320c9f38e84b623ab69e4aa3dfde178d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/popstar
echo "claude/port-helpup-paul"; check "claude/port-helpup-paul" 162c7518881dba3bb65cd5fa383ec2902ab5afff && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/port-helpup-paul
echo "claude/privacy-keys"; check "claude/privacy-keys" 4fb37fc1472c0151dce75d7e37313f9d70bb40b2 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/privacy-keys
echo "claude/privacy-swing-keys"; check "claude/privacy-swing-keys" b4c6bbb9b2dd1a9e7718effd652872869dbeb813 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/privacy-swing-keys
echo "claude/putting-gardens-v2"; check "claude/putting-gardens-v2" 6525ece31f9c40b99d39302ba5e5fb04b57044f3 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/putting-gardens-v2
echo "claude/putting-relief-markers"; check "claude/putting-relief-markers" e3418837e9bddbf41d6508cd01e0e17a45ba3933 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/putting-relief-markers
echo "claude/quick-round"; check "claude/quick-round" b4b2e01db952f6c17a88b3fabcbb68fae53c0bea && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/quick-round
echo "claude/race-clubhouse"; check "claude/race-clubhouse" afd691100b3764497c695fdad32b25bb403c8351 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/race-clubhouse
echo "claude/race-clubhouse-portrait"; check "claude/race-clubhouse-portrait" d8c719d21b086fa88b3a94a87b1e65b5cdeebb68 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/race-clubhouse-portrait
echo "claude/race-clubhouse-view"; check "claude/race-clubhouse-view" fe79184d531e56f947dd3024bb5d97175e6eb42e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/race-clubhouse-view
echo "claude/race-green-gates-only"; check "claude/race-green-gates-only" 26e1cb11600d7104f2ae7e22f238bbefabcc8b27 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/race-green-gates-only
echo "claude/race-tip-hotspot"; check "claude/race-tip-hotspot" 8b4958ed01fd3aa2431970efbee0d26d4a296221 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/race-tip-hotspot
echo "claude/range-hud-compact"; check "claude/range-hud-compact" 9d92f9dd5ac3c2e39077d83ec05f53b46dfdc963 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/range-hud-compact
echo "claude/readability"; check "claude/readability" 95d1f0c93808dff539aa2f8870d1f8d2dffa7bfa && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/readability
echo "claude/redteam"; check "claude/redteam" f5e6a541332d7af1c8d0e81d317a412441417074 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/redteam
echo "claude/redteam-followups"; check "claude/redteam-followups" 70eb2ad6e3625e44b5aa2a975950941a249adef7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/redteam-followups
echo "claude/remove-clubhouse-interior"; check "claude/remove-clubhouse-interior" 04dc05cfd7c38ad49fa81059b23905ebdf0bd34d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/remove-clubhouse-interior
echo "claude/resume-flight-wait"; check "claude/resume-flight-wait" e325c473aeb7c2258fe584d12ee53947edeb29d6 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/resume-flight-wait
echo "claude/resume-round-48"; check "claude/resume-round-48" 7e0047f5460f429de6cdd585685e114e22d32275 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/resume-round-48
echo "claude/resume-wrapup-retry"; check "claude/resume-wrapup-retry" 7beb6bd0edfa39d0991732f79b69ac9f752ae6b1 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/resume-wrapup-retry
echo "claude/resync-check-gaps"; check "claude/resync-check-gaps" 2768061b13a636475193c8fa7f05320328833668 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/resync-check-gaps
echo "claude/ride-with-daisy"; check "claude/ride-with-daisy" 8f7065058ed84f753fc17abe6bee4968b276dd03 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ride-with-daisy
echo "claude/rr-matchplay-fix-2"; check "claude/rr-matchplay-fix-2" f107115f5642cdf92bf8025c8ec37297e481e18a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/rr-matchplay-fix-2
echo "claude/runover-polish"; check "claude/runover-polish" 4224e2292edcac81d172e92a83dbb12b1ce40caf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/runover-polish
echo "claude/secret-island"; check "claude/secret-island" 8706849613b50ddcc84fe0589e106f91fc52ba88 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/secret-island
echo "claude/security-audit"; check "claude/security-audit" 6bc401125ce64c7ff85d00b50a2dac8d234c8e31 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/security-audit
echo "claude/serve-scale"; check "claude/serve-scale" 2026571761850ac20b22ceb7d2588aa66e1ef290 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/serve-scale
echo "claude/shot-feedback"; check "claude/shot-feedback" 63223a27878ca19b00fc239eaa2f4fa94899cf25 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/shot-feedback
echo "claude/softer-flight"; check "claude/softer-flight" c39b6ef4bb77387e4993e40594cea249a166354d && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/softer-flight
echo "claude/solid-structures"; check "claude/solid-structures" 675cd39d5df6bc26bfd891990fb71b4a78901fd7 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/solid-structures
echo "claude/sound-pass"; check "claude/sound-pass" 6fef43d9e201ecd560fa8f265ccf7f2b5beb0cf5 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/sound-pass
echo "claude/static-grass"; check "claude/static-grass" 273dd966d0907987890d77176e79c3d4d5a53c97 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/static-grass
echo "claude/swing-feedback-aids"; check "claude/swing-feedback-aids" 77bf1940a57e3e7f7ee1d9bc0d52bd182df11aef && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/swing-feedback-aids
echo "claude/taller-trees-v2"; check "claude/taller-trees-v2" 5e5f296285738d83f017fdd4ebd2c448bec56acb && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/taller-trees-v2
echo "claude/tap-steal-wording"; check "claude/tap-steal-wording" 864108121f9f19a7f03578fee75365786e6ab4f0 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/tap-steal-wording
echo "claude/test-flakes"; check "claude/test-flakes" b9d9d25face37eb95f8e6649dcab000c44382911 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/test-flakes
echo "claude/test-load-timeouts"; check "claude/test-load-timeouts" 3879dccb6097200c7528201174f4971337ee2d08 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/test-load-timeouts
echo "claude/test-tidyups"; check "claude/test-tidyups" c582df1c8ba49ecc9934b3535154a58489eef6b9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/test-tidyups
echo "claude/tests-reliable-53"; check "claude/tests-reliable-53" 3306b36cebad32a9d5d0cb9273b74ce57253bdc3 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/tests-reliable-53
echo "claude/tests-update"; check "claude/tests-update" 9e8b6c53c8fb8b3a5d0e351c420dad7483874b2b && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/tests-update
echo "claude/title-redesign"; check "claude/title-redesign" fcef328ad154aaf043d0f6bcafd92ac311f07cb9 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/title-redesign
echo "claude/title-settings-177"; check "claude/title-settings-177" 5ee32fce9306a208347dbe21715ae7290135a9e1 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/title-settings-177
echo "claude/tree-gap-fix"; check "claude/tree-gap-fix" 877b365f29b8c1e28873a4837c6b8edd1ffa6bc5 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/tree-gap-fix
echo "claude/tt-name-prompt"; check "claude/tt-name-prompt" 29c6ef41ca1024839dfc2530293b46fce4709cb4 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/tt-name-prompt
echo "claude/ui-polish-50"; check "claude/ui-polish-50" 2644d05c8a0be09b11ef65fa1d65cb404b5a52bf && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ui-polish-50
echo "claude/ux-drive-hud"; check "claude/ux-drive-hud" 3ff725ca462ad834f735e6547901dfac9ea0e00b && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ux-drive-hud
echo "claude/ux-fast-start"; check "claude/ux-fast-start" 843dd11e33a3c8a2633069f54a0244110e868e13 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ux-fast-start
echo "claude/ux-golf-controls"; check "claude/ux-golf-controls" ca0ac77d0579959f3a9452ff2eeaaeee81bc274a && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ux-golf-controls
echo "claude/ux-settings-a11y"; check "claude/ux-settings-a11y" fa75a215f14ed28a45610c31d691f19cc938b296 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/ux-settings-a11y
echo "claude/voice-refresh"; check "claude/voice-refresh" 9b0fbae9026d20bc5c4910b315831e615b5575ba && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/voice-refresh
echo "claude/voice-static"; check "claude/voice-static" 2986abb6f9cc7e03be5b986d825e87a7d6033e84 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/voice-static
echo "claude/volcano-calm"; check "claude/volcano-calm" adaefc972b3d776c22252eb676969e64d053da66 && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/volcano-calm
echo "claude/volcano-gardens"; check "claude/volcano-gardens" e6a6bc67801b8b433776229b719cb231f604b86e && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/volcano-gardens
echo "claude/volcano-putting"; check "claude/volcano-putting" a37a5fefd1eb8a0435cd54efdb18409a19b21b7c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/volcano-putting
echo "claude/wind-putt-break"; check "claude/wind-putt-break" 7f291936a9ff0868b52bd9d0eb600833969b242c && gh api -X DELETE repos/justlooking30/cart-chaos-golf/git/refs/heads/claude/wind-putt-break
