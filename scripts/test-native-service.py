"""Regression checks for WinSW shutdown, interrupted setup and Windows log handles."""
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
spec=importlib.util.spec_from_file_location('windows_service',Path(__file__).with_name('windows-service.py'))
service=importlib.util.module_from_spec(spec);spec.loader.exec_module(service)


class NativeServiceTests(unittest.TestCase):
    def test_winsw_stop_arguments_do_not_include_start_command(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(service,'RUNTIME',Path(folder)):
            service.service_xml()
            xml=ET.parse(Path(folder)/'YaoROService.xml').getroot()
            # WinSW 2.14.2 appends <arguments> to <stoparguments>.
            self.assertIsNone(xml.find('arguments'))
            command=xml.findtext('stoparguments')
            self.assertIn('signal-stop',command)
            self.assertNotIn('supervise',command)
            self.assertIn('supervise',xml.findtext('startarguments'))
            self.assertEqual(xml.findtext('startmode'),'Automatic')

    def test_initdb_alone_is_not_treated_as_completed_setup(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'PG_VERSION').write_text('18');(root/'runtime.json').write_text('{}')
            (root/'node.exe').touch();(root/'installed-runtimes.json').write_text('{}')
            with patch.multiple(service,RUNTIME=root,DATA=root,CONFIG=root/'runtime.json',NODE=root/'node.exe',RUN=root), \
                 patch.object(service,'supervisor_running',return_value=False), patch.object(service.subprocess,'run') as run:
                service.setup()
                self.assertEqual(run.call_count,1)
                self.assertEqual(run.call_args.args[0][-1],'setup-data')

    def test_exited_child_log_can_be_rotated_without_parent_handle_leak(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(service,'LOGS',Path(folder)):
            stack=service.Stack({})
            child=stack.spawn([sys.executable,'-c','print("first")'],'game.log');child.wait(timeout=10)
            path=Path(folder)/'game.log'
            with path.open('ab') as stream:stream.truncate(5*1024*1024+1)
            child=stack.spawn([sys.executable,'-c','print("second")'],'game.log');child.wait(timeout=10)
            self.assertTrue((Path(folder)/'game.log.1').exists())
            self.assertIn('second',path.read_text())


if __name__=='__main__':unittest.main(verbosity=2)
