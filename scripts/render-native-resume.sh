#!/bin/sh
# Linux only. Runs LibreOffice in an isolated, networkless mount namespace.
set -eu
work="$1"
mode="$2"
case "$work" in /tmp/pm-native-*) ;; *) exit 2;; esac
[ "$mode" = pdf ] || [ "$mode" = sample ] || exit 2
[ -d "$work" ] && [ ! -L "$work" ] || exit 2
# No application directory, database socket, secrets, host HOME or network mounted.
# The configured user must be able to create unprivileged user namespaces.
exec bwrap --unshare-all --die-with-parent --new-session --clearenv \
  --ro-bind /usr /usr --ro-bind /bin /bin --ro-bind /lib /lib --ro-bind-try /lib64 /lib64 \
  --ro-bind-try /etc/fonts /etc/fonts --ro-bind-try /etc/ld.so.cache /etc/ld.so.cache \
  --ro-bind-try /etc/localtime /etc/localtime --ro-bind-try /var/cache/fontconfig /var/cache/fontconfig \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$work" /work --chdir /work \
  --setenv HOME /work --setenv PATH /usr/bin:/bin --setenv LANG C.UTF-8 \
  /usr/bin/sh -c 'ulimit -t 35; ulimit -v 1500000; ulimit -f 40960; /usr/bin/libreoffice -env:UserInstallation=file:///work/lo --headless --nologo --nodefault --norestore --convert-to pdf --outdir /work /work/resume.docx >/dev/null; test -s /work/resume.pdf; if [ "$1" = sample ]; then /usr/bin/pdftoppm -f 1 -l 1 -singlefile -scale-to 550 -png /work/resume.pdf /work/thumbnail; fi' sh "$mode"
