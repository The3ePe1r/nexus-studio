"""Check the packaged app payload and executable architecture without launching foreign builds."""
from pathlib import Path
import hashlib
import json
import plistlib
import struct
import tarfile
import zipfile

packages = Path('release/product/downloads')
sums = {name: digest for digest, name in (line.split('  ') for line in (packages/'SHA256SUMS.txt').read_text().splitlines())}
version = json.loads(Path('package.json').read_bytes())['version']

def check_payload(read, prefix):
    assert json.loads(read(prefix+'package.json'))['version'] == version
    for child in Path('dist').rglob('*'):
        if child.is_file():
            assert read(prefix+child.as_posix()) == child.read_bytes(), child

for system in ['windows','linux','macos']:
    for cpu in ['x64','arm64']:
        root = f'Nexus-Studio-{system}-{cpu}'
        archive = packages/(root+('.tar.gz' if system=='linux' else '.zip'))
        with archive.open('rb') as source:
            assert hashlib.file_digest(source,'sha256').hexdigest()==sums[archive.name]
        if system=='linux':
            with tarfile.open(archive,'r:gz') as bundle:
                files={}
                for entry in bundle:
                    assert not entry.name.startswith(root+'/resources/app/example/'), entry.name
                    if entry.name==root+'/nexus-studio':
                        assert entry.mode & 0o111
                        data=bundle.extractfile(entry).read(64)
                        assert data[:4]==b'\x7fELF' and struct.unpack_from('<H',data,18)[0]=={'x64':62,'arm64':183}[cpu]
                        files['exe']=True
                    if entry.isfile() and entry.name.startswith(root+'/resources/app/'):
                        files[entry.name]=bundle.extractfile(entry).read()
                assert files['exe']
                check_payload(files.__getitem__,root+'/resources/app/')
        else:
            with zipfile.ZipFile(archive) as bundle:
                assert not any('/resources/app/example/' in name.lower() for name in bundle.namelist())
                assert bundle.testzip() is None
                if system=='windows':
                    with bundle.open(root+'/Nexus Studio.exe') as exe:
                        data=exe.read(4096)
                    offset=struct.unpack_from('<I',data,60)[0]
                    assert data[offset:offset+4]==b'PE\x00\x00'
                    assert struct.unpack_from('<H',data,offset+4)[0]=={'x64':0x8664,'arm64':0xaa64}[cpu]
                    check_payload(bundle.read,root+'/resources/app/')
                else:
                    contents='Nexus Studio.app/Contents/'
                    info=plistlib.loads(bundle.read(contents+'Info.plist'))
                    assert info['CFBundleIdentifier']=='studio.nexus.editor'
                    assert info['CFBundleShortVersionString']==version
                    assert bundle.read(contents+'_CodeSignature/CodeResources')
                    assert bundle.read(contents+'Resources/'+info['CFBundleIconFile']).startswith(b'icns')
                    name=contents+'MacOS/'+info['CFBundleExecutable']
                    assert bundle.getinfo(name).external_attr>>16 & 0o111
                    data=bundle.read(name)
                    assert struct.unpack_from('<II',data)==(0xfeedfacf,{'x64':0x1000007,'arm64':0x100000c}[cpu])
                    check_payload(bundle.read,contents+'Resources/app/')
        print('Verified',archive.name,flush=True)
