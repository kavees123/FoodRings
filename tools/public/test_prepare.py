#!/usr/bin/env python3
"""Offline tests for the asset importer; fixtures are short invented strings."""
import hashlib
import io
from pathlib import Path
import tarfile
from tempfile import TemporaryDirectory
from unittest import mock
import zipfile

import prepare_assets as prep

def row(path,data,**more):
    return dict(path=path,bytes=len(data),sha256=hashlib.sha256(data).hexdigest(),**more)

def run():
    data=b"synthetic runtime asset"
    other=b"synthetic menu overlay"
    record=row("app/libs/runtime.jar",data)
    menu=row("app/src/main/assets/moremenus.js",other)
    with TemporaryDirectory() as temp:
        root=Path(temp)
        overlay=root/".local/menus"
        manifest={"runtime":[record],"private_menu_overlay":[menu]}
        archive=root/"fixture.zip"
        with zipfile.ZipFile(archive,"w") as z:
            z.writestr("FoodRings/"+record["path"],data)
            z.writestr("FoodRings/"+menu["path"],other)
            z.writestr("../unwanted/secret.txt",b"ignored")
        with mock.patch.multiple(prep,ROOT=root,MANIFEST=manifest,OVERLAY=overlay):
            prep.install_original(archive,True)
            assert (root/record["path"]).read_bytes()==data
            assert (overlay/"moremenus.js").read_bytes()==other
            assert not (root/menu["path"]).exists()
            assert not (root/"unwanted").exists()
            with zipfile.ZipFile(archive,"w") as z:
                z.writestr("FoodRings/"+record["path"],b"X"*len(data))
            try:prep.install_original(archive,False)
            except ValueError:pass
            else:raise AssertionError("Accepted wrong digest")
            assert (root/record["path"]).read_bytes()==data
            # The pinned model reader supports raw and archived bytes.
            assert prep.match_model(data,record)==data
            stream=io.BytesIO()
            with tarfile.open(fileobj=stream,mode="w:gz") as t:
                info=tarfile.TarInfo("nested/model.tflite")
                info.size=len(data)
                t.addfile(info,io.BytesIO(data))
            assert prep.match_model(stream.getvalue(),record)==data
            stream=io.BytesIO()
            with zipfile.ZipFile(stream,"w") as z:
                z.writestr("model.tflite",data)
            assert prep.match_model(stream.getvalue(),record)==data
    print("Asset checks passed: pinned restore, corrupt asset rejection, local-only overlay, archive safety and model extraction.")

if __name__=="__main__":run()
