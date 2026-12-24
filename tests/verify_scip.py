import importlib.util
import json
from pathlib import Path
from fastapi import HTTPException

spec = importlib.util.spec_from_file_location('backend', Path(__file__).parent.parent / 'scip-backend/app.py')
backend = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backend)
assert backend.health()['ok']
assert backend.self_test()['ok']
config = dict(cars=[dict(id='A', destination='1', length=15), dict(id='B', destination='2', length=15)],
              tracks=[dict(name='I', capacity=60, initial=['B','A'], goal=[]),
                      dict(name='II', capacity=60, initial=[], goal=['A','B']),
                      dict(name='III', capacity=60, initial=[], goal=[])],
              goalMode='custom', headshunt=60, locomotive=20, timeLimit=1, poolSize=20)
reports = []
for strategy in ('auto','astar','dfs','brfs','best','cbfs','sanr'):
    result = backend.solve(backend.SolveBody(**config, searchStrategy=strategy))
    assert result['solverEngine'] == 'scip'
    assert result['totalCost'] is not None, (strategy, result['status'])
    tracks = [t['initial'][:] for t in config['tracks']]
    load = []
    for op in result['operations']:
        i, cars = op['track'] - 1, op['cars']
        if op['kind'] == 'PULL':
            assert not load and tracks[i][:len(cars)] == cars
            del tracks[i][:len(cars)]
            load = cars[:]
        else:
            assert load[-len(cars):] == cars
            del load[-len(cars):]
            tracks[i] = cars + tracks[i]
        assert len(load)*15 + 20 <= config['headshunt']
        assert all(len(row)*15 <= t['capacity'] for row,t in zip(tracks,config['tracks']))
        assert sorted(load + [c for row in tracks for c in row]) == ['A','B']
    assert not load and tracks == [t['goal'] for t in config['tracks']]
    reports.append(dict(strategy=strategy, status=result['status'], cost=result['totalCost']))
try:
    backend.solve(backend.SolveBody())
    raise AssertionError('invalid input accepted')
except HTTPException as exc:
    assert exc.status_code == 400
Path(__file__).with_name('verification.json').write_text(json.dumps(reports, indent=2), encoding='utf-8')
print(json.dumps(reports, indent=2))
