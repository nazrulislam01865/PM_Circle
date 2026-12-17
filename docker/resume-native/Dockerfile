FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-writer poppler-utils fonts-dejavu fonts-liberation && rm -rf /var/lib/apt/lists/*
WORKDIR /work
ENTRYPOINT ["/bin/sh", "-c", "libreoffice -env:UserInstallation=file:///tmp/lo --headless --nologo --nodefault --norestore --convert-to pdf --outdir /work /work/resume.docx >/dev/null && test -s /work/resume.pdf && if [ \"$1\" = sample ]; then pdftoppm -f 1 -l 1 -singlefile -scale-to 550 -png /work/resume.pdf /work/thumbnail; fi", "sh"]
