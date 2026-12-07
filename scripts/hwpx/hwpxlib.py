"""hwpx 읽기·쓰기 도우미 (mimetype은 맨 앞, 무압축 유지)"""
import zipfile


def read_hwpx(path):
    z = zipfile.ZipFile(path)
    return [(i, z.read(i.filename)) for i in z.infolist()]


def write_hwpx(path, items):
    """items: [(ZipInfo or name, bytes)] — 순서 유지, mimetype은 STORED"""
    with zipfile.ZipFile(path, 'w') as out:
        for info, data in items:
            name = info.filename if hasattr(info, 'filename') else info
            if name == 'mimetype':
                out.writestr(zipfile.ZipInfo('mimetype'), data, compress_type=zipfile.ZIP_STORED)
            else:
                out.writestr(name, data, compress_type=zipfile.ZIP_DEFLATED)
