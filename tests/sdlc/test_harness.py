"""Offline structural checks; do not claim native host discovery or dispatch."""
import re
import unittest
from pathlib import Path

try:
    import tomllib
except ModuleNotFoundError:
    import tomli as tomllib  # Python 3.10 requires the separately installed tomli package.

ROOT = Path(__file__).resolve().parents[2]
SKILLS = ROOT / '.agents/skills'
AGENTS = ROOT / '.codex/agents'
ROLES = ('intent', 'spec', 'architect', 'developer', 'reviewer', 'researcher')
SKILL_NAMES = ('sdlc-work', 'sdlc-setup', 'sdlc-doctor', 'sdlc-reflect',
               'sdlc-tdd', 'sdlc-code-review', 'sdlc-bug-diagnosis', 'sdlc-smallest-change')


def load_toml(path):
    with path.open('rb') as stream:
        return tomllib.load(stream)


def frontmatter(path):
    text = path.read_text(encoding='utf-8')
    if not text.startswith('---\n') or '\n---\n' not in text[4:]:
        raise ValueError(f'{path} has no YAML frontmatter')
    return text[4:].split('\n---\n', 1)[0]


class HarnessStructureTests(unittest.TestCase):
    def test_project_config_is_valid_toml_and_existing_plugins_stay_disabled(self):
        config = load_toml(ROOT / '.codex/config.toml')
        for key in ('ai-sdlc@tripplan-local', 'ai-sdlc@ai-sdlc-local'):
            self.assertFalse(config.get('plugins', {}).get(key, {}).get('enabled', True), key)

    def test_six_agents_have_valid_names_and_resolvable_canonical_role_contract(self):
        for name in ROLES:
            with self.subTest(agent=name):
                path = AGENTS / f'{name}.toml'
                config = load_toml(path)
                self.assertEqual(config.get('name'), name)
                self.assertIsInstance(config.get('description'), str)
                self.assertTrue(config['description'].strip())
                instruction = config.get('developer_instructions')
                self.assertIsInstance(instruction, str)
                self.assertTrue(instruction.strip())
                target = f'.agents/skills/sdlc-work/references/roles/{name}.md'
                self.assertIn(target, instruction)
                self.assertTrue((ROOT / target).is_file())
                # Optional settings are owner-customizable; availability is checked by the host.
                for key in ('model', 'model_reasoning_effort'):
                    if key in config:
                        self.assertIsInstance(config[key], str)
                        self.assertTrue(config[key].strip())

    def test_skill_entrypoints_have_valid_basic_metadata(self):
        for name in SKILL_NAMES:
            with self.subTest(skill=name):
                metadata = frontmatter(SKILLS / name / 'SKILL.md')
                match = re.search(r'^name:\s*["\']?([^\s"\']+)', metadata, re.MULTILINE)
                self.assertIsNotNone(match, 'missing skill name')
                self.assertEqual(match.group(1), name)
                self.assertRegex(metadata, r'(?m)^description:\s*\S')
                self.assertLessEqual(len(name), 64)
                self.assertRegex(name, r'^[a-z0-9]+(?:-[a-z0-9]+)*$')

    def test_coordinator_is_explicit_only(self):
        path = SKILLS / 'sdlc-work/agents/openai.yaml'
        content = path.read_text(encoding='utf-8')
        # Scoped format check: the metadata uses a simple policy mapping.
        self.assertRegex(content, r'(?m)^policy:\s*$')
        self.assertRegex(content, r'(?m)^\s+allow_implicit_invocation:\s*false\s*$')

    def test_markdown_links_in_skill_sources_resolve(self):
        missing = []
        for path in SKILLS.rglob('*.md'):
            if path.parts[-2] not in SKILL_NAMES and 'sdlc-work' not in path.parts:
                continue
            for link in re.findall(r'\]\(([^)]+)\)', path.read_text(encoding='utf-8')):
                target = link.split('#', 1)[0].strip().strip('<>')
                if not target or '://' in target or target.startswith(('mailto:', '#', '/')):
                    continue
                # Template placeholders are not static reference paths.
                if any(char in target for char in '<>{}*'):
                    continue
                if not (path.parent / target).exists():
                    missing.append(f'{path.relative_to(ROOT)} -> {target}')
        self.assertEqual(missing, [])

    def test_workflow_and_role_files_are_present(self):
        base = SKILLS / 'sdlc-work/references'
        for name in ('feature', 'bug', 'spike'):
            self.assertTrue((base / 'workflows' / f'{name}.md').is_file(), name)
        for name in ROLES:
            self.assertTrue((base / 'roles' / f'{name}.md').is_file(), name)
        for name in ('routing', 'modes', 'runtime'):
            self.assertTrue((base / 'core' / f'{name}.md').is_file(), name)


if __name__ == '__main__':
    unittest.main()
