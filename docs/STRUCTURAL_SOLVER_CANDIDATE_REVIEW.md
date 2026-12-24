# Structural solver candidate review

**Review date:** 2026-12-24  
**Decision:** retain the existing pinned PyNite worker for the current first-order linear frame scope; do not upgrade or add a second solver in this increment.

## Repository runtime boundary

The web application is React/TypeScript/Three.js (see `package.json`). The structural execution path is a separate Python worker, not a browser-native WASM solver. The current worker pins PyNiteFEA 3.2.1 to immutable source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`, checks out that exact revision in CI, and verifies its MIT license file. The worker uses SI model plans and explicit six-DOF nodal / twelve-component member-end result contracts.

A browser-native numerical engine could reduce server-worker dependency, but would require a separate verified element formulation, sparse linear algebra, releases, support constraints, load transformations, conditioning, mechanism diagnostics and benchmark parity. No such replacement is justified by a name or marketing claim, so none is selected here.

## Candidate A: PyNiteFEA

- **Formulation/scope:** 3D elastic structural FEA, including frame members, nodal/member point/distributed loads, plates/quads and support reactions, according to its upstream project description.
- **Runtime:** Python package; compatible with the repository's isolated Python 3.11 worker. Not a browser-native library.
- **License:** MIT as declared by PyPI and verified against the immutable source checkout's LICENSE file in the existing CI workflow.
- **Current pin:** 3.2.1 at immutable Git revision `88787712a4b0ff2269d266dbef75612e7f8802a9`.
- **Maintenance/release observation:** PyPI lists 3.2.2 (2026-12-05) and 3.3.0 (2026-12-12) after the repository's 3.2.1 pin. The 3.2.1, 3.2.2 and 3.3.0 package files currently show no PyPI provenance attestations. The package changelog contains numerical/result fixes across these releases; that makes a controlled upgrade assessment worthwhile, not an automatic version bump.
- **Decision:** retain 3.2.1 for reproducibility while auditing the current adapter. Evaluate 3.2.2/3.3.0 separately using immutable source commits, release diffs, license checks, benchmark parity, worker regressions and dependency hashes before upgrading.

Primary sources:
- [PyPI PyNiteFEA 3.2.1](https://pypi.org/project/PyNiteFEA/3.2.1/)
- [PyPI PyNiteFEA 3.2.2](https://pypi.org/project/PyNiteFEA/3.2.2/)
- [PyPI PyNiteFEA 3.3.0](https://pypi.org/project/PyNiteFEA/3.3.0/)
- [Pinned Member3D implementation](https://github.com/JWock82/Pynite/blob/88787712a4b0ff2269d266dbef75612e7f8802a9/Pynite/Member3D.py)

## Candidate B: OpenSeesPy

- **Formulation/scope:** Python interpreter/interface to the OpenSees structural analysis framework; broad finite-element and nonlinear analysis capabilities.
- **Runtime:** compiled platform-specific extension packages; Python >=3.10 according to PyPI. This is a server/worker runtime, not a browser-native engine.
- **License/commercial restriction:** the OpenSeesPy project's own README states that it is free for research, education and internal use, while commercial redistribution (including a cloud service that uses `import openseespy`) requires a separate license similar to the OpenSees.exe commercial redistribution license.
- **Decision:** do not adopt for this commercial-capable platform unless written licensing terms for the intended hosted service are obtained and reviewed. Technical capability alone does not clear this blocker.

Primary sources:
- [OpenSeesPy project README and commercial redistribution notice](https://github.com/zhuminjie/OpenSeesPy)
- [OpenSeesPy PyPI package](https://pypi.org/project/openseespy/)

## API and transformation decisions

The current PyNite worker is first-order linear only. Its model plan defines SI units, global X/Y/Z, nodal DOFs `DX,DY,DZ,RX,RY,RZ`, and member end-action order `fxi,fyi,fzi,mxi,myi,mzi,fxj,fyj,fzj,mxj,myj,mzj`. The worker preserves explicit supports and twelve release flags.

The current transformation increment mirrors `Member3D.T()` at the immutable pinned revision. It deliberately maps only member-local force directions `Fx/Fy/Fz`; local moments and twelve-component end-action transforms require separate verification. No result is marked independently equilibrium-verified until applied load resultants, support reactions and member actions have been reconciled with closed-form fixtures.

## Verification and remaining gates

- Existing pinned-source CI checks the exact Git revision and MIT license, installs pinned numerical dependencies and runs worker/analytical tests.
- This candidate review is documentary; it does not execute a solver or establish numerical correctness.
- Remaining: PyNite release upgrade comparison; local moment and distributed-load vector transforms; worker integration; independent global force/moment and member free-body audits; singularity/conditioning and internal mechanism diagnostics; broader beam/truss/frame benchmarks; qualified engineering review.
- No solver output establishes code compliance, structural adequacy, stability, safety or construction readiness. Human engineering review remains mandatory.
