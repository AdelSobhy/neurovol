"""Downloads the Medical Segmentation Decathlon brain tumour data (7.6 GB) into data/msd.

Uses several connections, continues where it stopped, checks the MD5 and extracts.
Data license: CC-BY-SA 4.0, http://medicaldecathlon.com
"""

import hashlib
import http.client
import tarfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

URL = "https://msd-for-monai-eu.s3.amazonaws.com/Task01_BrainTumour.tar"
MD5 = "240a19d752f0d9e9101544901065d872"  # same checksum MONAI uses
FOLDER = Path(__file__).resolve().parent / "data" / "msd"
CHUNK = 32 * 2**20
CONNECTIONS = 8


def fetch(index: int, size: int, parts: Path) -> int:
    """Downloads one chunk, adding to what is already on disk after an interruption."""
    start, length = index * CHUNK, min(CHUNK, size - index * CHUNK)
    target = parts / f"{index:05d}"
    received, failures = 0, 0
    while True:
        have = target.stat().st_size if target.exists() else 0
        if have == length:
            return received
        if have > length:
            target.unlink()
            continue
        try:
            request = urllib.request.Request(URL, headers={"Range": f"bytes={start + have}-{start + length - 1}"})
            with urllib.request.urlopen(request, timeout=30) as response, target.open("ab") as out:
                if response.status != 206:
                    raise OSError(f"server answered {response.status}")
                while block := response.read(2**18):
                    out.write(block)
                    received += len(block)
                    failures = 0
        except (OSError, http.client.HTTPException) as error:
            failures += 1
            if failures > 30:
                raise RuntimeError(f"chunk {index} keeps failing: {error}") from error
            time.sleep(min(60, 2 * failures))


def main() -> None:
    if (FOLDER / "Task01_BrainTumour" / "dataset.json").exists():
        print("already downloaded")
        return
    parts = FOLDER / "parts"
    parts.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(URL, method="HEAD"), timeout=60) as response:
        size = int(response.headers["Content-Length"])
    count = -(-size // CHUNK)
    began, received = time.time(), 0
    with ThreadPoolExecutor(CONNECTIONS) as pool:
        jobs = [pool.submit(fetch, i, size, parts) for i in range(count)]
        for done, job in enumerate(as_completed(jobs), 1):
            received += job.result()
            if done % 10 == 0 or done == count:
                print(f"{done}/{count} chunks, {received / 1e6 / (time.time() - began):.1f} MB/s", flush=True)

    digest = hashlib.md5()
    archive = FOLDER / "Task01_BrainTumour.tar"
    with archive.open("wb") as out:
        for i in range(count):
            data = (parts / f"{i:05d}").read_bytes()
            digest.update(data)
            out.write(data)
    if digest.hexdigest() != MD5:
        raise RuntimeError(f"checksum mismatch: {digest.hexdigest()}")
    print("checksum ok, extracting", flush=True)
    with tarfile.open(archive) as tar:
        tar.extractall(FOLDER, filter="data")
    archive.unlink()
    for part in parts.iterdir():
        part.unlink()
    parts.rmdir()
    print("done")


if __name__ == "__main__":
    main()
